// Two versions of a scene side by side for readers who are not told which is which. Run through scripts/mission-pair.mjs.
//   makePair({folder,sides,page,limits,secrets})   `sides`: {old,new}, each {film, frames, steps}   writes <folder>/one, <folder>/two and <folder>/key.json
// `one` and `two` hold the same pictures with the letters exchanged, so that a reader's liking for what stands first cancels out. Which of them
// has the old version as A is tossed, and only key.json says so. It lies outside the readers' folders.
// The pictures are matched by the steps of the scene, not by the clock: a step both versions have stands beside itself, and what only one has
// stands beside what the other has in its place. Where one is shorter, its column has gaps.
import {randomInt} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,readdirSync,renameSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tokensOfImage,tokensOfText,transcript} from './packet-text.mjs';
import {COMPOSE,clockOf} from './sheets.mjs';

export const READERS=['one','two'],EVERY=5,MOST=36; // seconds between two pictures of a film; the most rows of pictures a reader gets
/** The coin. {one:{A,B}, two:{A,B}} with 'old' and 'new'; `two` is always the other way round. */
export function toss(coin=randomInt(2)){const straight={A:'old',B:'new'},turned={A:'new',B:'old'};return coin?{one:turned,two:straight}:{one:straight,two:turned};}
/** Turns the coin over. */
export const flip=key=>({...key,one:key.two,two:key.one});

/** Which part of one version stands beside which part of the other. `a`,`b`: [{step,from,to}] in play order. [{a:{from,to}|null, b:…|null}] */
export function sideBySide(a,b){
  // The longest run of steps that both have, in the same order.
  const best=Array.from({length:a.length+1},()=>Array(b.length+1).fill(0));
  for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--)best[i][j]=a[i].step===b[j].step?best[i+1][j+1]+1:Math.max(best[i+1][j],best[i][j+1]);
  const parts=[],span=rows=>rows.length?{from:rows[0].from,to:rows.at(-1).to}:null;let i=0,j=0,p=0,q=0;
  const between=()=>{if(i>p||j>q)parts.push({a:span(a.slice(p,i)),b:span(b.slice(q,j))});};
  while(i<a.length&&j<b.length){
    if(a[i].step===b[j].step){between();parts.push({a:span([a[i]]),b:span([b[j]])});p=++i;q=++j;}
    else if(best[i+1][j]>=best[i][j+1])i++;else j++;
  }
  i=a.length;j=b.length;between();return parts;
}
/** The rows of pictures: [{a:moment|null, b:moment|null}], one row for every picture of the longer one. No picture is shown twice. `every`: only each so-manieth moment of both. */
export function rowsOf(a,b,every=1){
  const rows=[],within=(side,span)=>span?side.moments.filter(row=>row.at>=span.from&&row.at<span.to).filter((row,i)=>i%every===0):[];
  for(const part of sideBySide(a.steps,b.steps)){
    const p=within(a,part.a),q=within(b,part.b),n=Math.max(p.length,q.length),spread=list=>{const at=Array(n).fill(null);for(const [i,row] of list.entries())at[list.length===1?0:Math.round(i*(n-1)/(list.length-1))]=row;return at;};
    const x=spread(p),y=spread(q);for(let i=0;i<n;i++)rows.push({a:x[i],b:y[i]});
  }
  return rows;
}
const SCALES=[.5,.45,.4],BAR=18,GAP=8,TALL=880; // a picture against the screen's 1280 × 720
/** The sheets: A on the left, B on the right, moments from top to bottom. */
export function layOut(rows,scale=SCALES[0]){
  const W=1280*scale,H=720*scale,sheets=[];let sheet;
  for(const row of rows){
    const small=[row.a,row.b].some(moment=>moment?.more.length),high=H+BAR+(small?H/2+BAR:0);
    if(!sheet||sheet.height+high>TALL)sheets.push(sheet={frames:[],width:2*W+GAP,height:0});
    for(const [column,letter,moment] of [[0,'A',row.a],[1,'B',row.b]]){if(!moment)continue;const x=column*(W+GAP),y=sheet.height;
      sheet.frames.push({side:letter,file:moment.file,label:`${letter} · ${clockOf(moment.at)}`,x,y,w:W,h:H});
      for(const [i,file] of moment.more.entries())sheet.frames.push({side:letter,file,label:`${letter} · ${clockOf(moment.at+i+1)}`,x:x+i*W/2,y:y+H+BAR,w:W/2,h:H/2});}
    sheet.height+=high;
  }
  return sheets;
}
const priceOf=sheets=>sheets.reduce((sum,sheet)=>sum+tokensOfImage(sheet.width,sheet.height),0);
/** As many moments as `most` rows and the reader's budget allow, the same for both; the pictures get smaller before there are fewer. {rows, every, scale} */
export function choose(a,b,{most,budget}){
  for(let every=1;;every++){const rows=rowsOf(a,b,every);if(rows.length<=most)for(const scale of SCALES)if(priceOf(layOut(rows,scale))<=budget)return {rows,every,scale};if(rows.length<=2)return {rows,every,scale:SCALES.at(-1)};}
}

const FILES=/^(read-me-first\.txt|words-[AB]\.txt|pair-\d{2,3}\.jpg)$/;
const TELLS=/\b(old|new|older|newer|before|after|version|revision|previous|original|updated?|changed|fixed|commit|branch|20[2-9]\d)\b/i,NUMBERED=/\b(version|revision|build)\s*(no\.?\s*)?v?\d|\b20[2-9]\d-\d\d-\d\d\b/i;
/** What in a reader's folder says which version is which: [text]. `own`: what this file wrote, `game`: the game's words, `secrets`: names of the two versions. */
export function leaks({files,own=[],game=[],secrets=[]}){
  const found=files.filter(name=>!FILES.test(name)).map(name=>'a file called '+name),say=(where,match)=>{if(match)found.push(`${where}: “${match[0]}”`);};
  for(const text of own)say('our own words',TELLS.exec(text));
  for(const text of [...own,...game]){say('the words',NUMBERED.exec(text));for(const secret of secrets)if(secret.length>=5&&text.toLowerCase().includes(secret.toLowerCase()))found.push(`the words name “${secret}”`);}
  return found;
}
export function readMe(sides,{rows,every}){
  const [a,b]=['A','B'].map(letter=>sides[letter].film),lines=film=>film.controls.split('\n').filter(line=>line.trim()&&!/^Fly for \d+ seconds, then reopen/.test(line)),only=(x,y)=>lines(x).filter(line=>!lines(y).includes(line)),both=lines(a).filter(line=>lines(b).includes(line));
  return ['These are two recordings of the same part of a space game, A and B, shown as the player sees them. The same test pilot flies both. A and B are only names: they say nothing about where a recording comes from.','',
    `pair-01.jpg and so on: A is always on the left and B on the right, with the time of each recording above each picture. Read from top to bottom. One picture every ${every*EVERY} seconds, and two smaller pictures under it are 1 and 2 seconds later. Pictures that stand beside each other show the same point of the story, so their times can differ. An empty place means that this recording has fewer pictures there, because that part of it is shorter.`,
    'words-A.txt and words-B.txt: every word on the screen of each recording, with the time it came, and every line heard on the radio. Small print on a picture stands there in full. There is no sound in this folder.',
    `A lasts ${clockOf(a.seconds)} and B lasts ${clockOf(b.seconds)}. Each is one part of a longer mission: it begins and ends in the middle.`,
    'A test pilot is flying, not a person. Its way of flying is not part of the game.','','The controls the player can look up:','',...both,...[['A',only(a,b)],['B',only(b,a)]].flatMap(([letter,rows])=>rows.length?['',`Only in ${letter}:`,...rows]:[])].join('\n')+'\n';
}
/** Writes both readers' folders. Returns what it cost and where it is. */
export async function makePair({folder,sides,page,limits,secrets,key}){
  const words=Object.fromEntries(Object.entries(sides).map(([name,{film}])=>[name,transcript(film.words,film.seconds,film.radio)])),spent=tokensOfText(words.old+words.new)+2500;
  const chosen=choose({moments:sides.old.film.moments,steps:sides.old.steps},{moments:sides.new.film.moments,steps:sides.new.steps},{most:MOST,budget:limits.readerTokens-spent});
  let price=0,count=0;
  for(const reader of READERS){
    const at=join(folder,reader),is=key[reader],rows=chosen.rows.map(row=>({a:is.A==='old'?row.a:row.b,b:is.A==='old'?row.b:row.a})),sheets=layOut(rows,chosen.scale);rmSync(at,{recursive:true,force:true});mkdirSync(at,{recursive:true});
    for(const [i,sheet] of sheets.entries()){
      const frames=sheet.frames.map(frame=>({...frame,side:undefined,file:undefined,data:readFileSync(join(sides[is[frame.side]].frames,frame.file)).toString('base64')}));
      writeFileSync(join(at,`pair-${String(i+1).padStart(2,'0')}.jpg`),Buffer.from(await page.js(`${COMPOSE}(${JSON.stringify(frames)},[],${sheet.width},${sheet.height})`),'base64'));
    }
    const first=readMe({A:sides[is.A],B:sides[is.B]},chosen);for(const letter of ['A','B'])writeFileSync(join(at,`words-${letter}.txt`),words[is[letter]]);writeFileSync(join(at,'read-me-first.txt'),first);
    const found=leaks({files:readdirSync(at),own:[first.split('The controls the player can look up')[0]],game:[words.old,words.new,sides.old.film.controls,sides.new.film.controls],secrets});
    if(found.length){rmSync(at,{recursive:true,force:true});throw Error(`Reader ${reader} could tell the versions apart by ${found.join('; ')}.`);}
    price=priceOf(sheets)+tokensOfText(words.old+words.new+first);count=sheets.length;
  }
  // Answers to the other order would be undone with the wrong key.
  const answers=join(folder,'answers');if(existsSync(answers)&&readdirSync(answers).length)renameSync(answers,join(folder,'answers-of-an-earlier-pair-'+Date.now().toString(36)));mkdirSync(answers,{recursive:true});
  writeFileSync(join(folder,'key.json'),JSON.stringify(key,null,1));
  return {moments:chosen.rows.length,every:chosen.every*EVERY,sheets:count,tokens:price};
}
/** The steps of a film with what comes before the first one, from the judge's timing.json. */
export const stepsOf=(timing,seconds)=>[...(timing[0]?.from>0?[{step:'',from:0,to:timing[0].from}]:[]),...timing.map((row,i)=>({step:row.step,from:row.from,to:timing[i+1]?.from??seconds+1}))];
