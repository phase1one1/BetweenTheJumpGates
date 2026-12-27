// The same scene of a mission in two versions of the game, side by side for readers who are not told which is which.
//   node scripts/mission-pair.mjs <missionId> --scene <step> [--scenes N] --before <revision|folder> [--after <revision|folder>] --port P
//     --after          default: this checkout as it stands, uncommitted edits included
//     --before-scene <step>, --before-scenes N    when the older version has other steps there
//     --film before|after   makes only that film and stops. A film lasts as long as the scene; one that is there already is used again
//     --again          uses no film that is there already
//     --flip           only turns the coin over: the same films with the letters exchanged, for a second pair of readers
// Both versions are flown by this harness with the same pilot, seed and past, and filmed in their own client (tools/review/pair.mjs).
// Results: .tmp/mission-pair/<missionId>-<step>/: one/ and two/ for one reader each, key.json (never for a reader), film/, answers/.
// Then: give each reader the prompt “for a pair” (docs/reviews/cold-reader-prompt.md) and a folder, save the answers as answers/one.txt and
// answers/two.txt, and run node tools/review/pair-verdict.mjs <the folder>. Windows and Microsoft Edge only.
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {cpSync,existsSync,mkdirSync,readFileSync,readdirSync,rmSync,statSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {harnessHash} from '../tools/playtest/version.mjs';
import {fitGame} from '../tools/playtest/revisions.mjs';
import {freeze,removeCopy} from '../tools/review/frozen.mjs';
import {flip,makePair,stepsOf,toss} from '../tools/review/pair.mjs';
import {launchEdge} from '../tools/validation/lib/edge.mjs';
import {linuxNode,wslPath} from '../tools/validation/lib/host.mjs';

const root=resolve(fileURLToPath(new URL('..',import.meta.url))),args=process.argv.slice(2),has=name=>args.includes('--'+name),option=(name,fallback)=>has(name)?args[args.indexOf('--'+name)+1]??'':fallback;
const refuse=text=>{console.error(text);process.exit(2);},id=args[0],scene=option('scene'),count=+option('scenes',1),port=+option('port',0),only=option('film');
const plain=text=>/^[a-z0-9-]+$/i.test(text??''),wanted={old:{source:option('before'),step:option('before-scene',scene),count:+option('before-scenes',count)},new:{source:option('after',root),step:scene,count}};
if(!plain(id)||!plain(scene)||!plain(wanted.old.step)||[count,wanted.old.count].some(n=>!(n>=1&&n<=20)))refuse('usage: node scripts/mission-pair.mjs <missionId> --scene <step> [--scenes N] --before <revision|folder> [--after …] --port P');
if(process.platform!=='win32')refuse('The films are made with the real client in Microsoft Edge: run this under Windows.');
if(!has('flip')&&(!wanted.old.source||!(port>0)))refuse('Say what to compare with (--before <revision|folder>) and a free port (--port P).');
if(only!==undefined&&!['before','after'].includes(only))refuse('--film takes before or after.');
const folder=join(root,'.tmp/mission-pair',id+'-'+scene),filmOf=side=>join(folder,'film',side),json=file=>{try{return JSON.parse(readFileSync(file,'utf8'));}catch{return null;}},save=(file,value)=>writeFileSync(file,JSON.stringify(value,null,1));
const HARNESS=['tools/playtest','tools/review','tools/validation/lib','tools/reports/storyboard'];
// The harness as it stands, by content: a film made with another one is not used again.
const harness=harnessHash()+createHash('sha1').update(['record','packet','packet-text','sheets','pair-fly','player/playback'].map(name=>readFileSync(join(root,'tools/review',name+'.mjs'),'utf8')).join('\0')).digest('hex').slice(0,6);

let child=null,stopped=false;const copies={};for(const signal of ['SIGINT','SIGTERM','SIGHUP'])process.on(signal,()=>{stopped=true;child?.kill();});
const run=(cwd,program,words)=>stopped?Promise.resolve({code:130,out:''}):new Promise(done=>{let out='';child=spawn(program,words,{cwd,stdio:['ignore','pipe','inherit']});child.stdout.on('data',data=>{out+=data;});child.on('error',error=>{console.error(error.message);done({code:1,out});});child.on('close',code=>{done({code:stopped?130:code??1,out});});});
const linux=(cwd,...words)=>run(cwd,'wsl.exe',['--cd',wslPath(cwd),'-e',linuxNode(),...words]);

/** The version in a copy of its own, with this harness in it. Its results go to film/<side>. */
async function copyOf(side){
  const {source}=wanted[side],place=existsSync(source)&&statSync(source).isDirectory()?resolve(source):null,live=filmOf(side);mkdirSync(live,{recursive:true});
  const copy=await freeze(place??root,{live,home:join(root,'.tmp/mission-review/.source'),...(!place&&{revision:source})});copies[side]=copy;
  for(const name of HARNESS){rmSync(join(copy.folder,name),{recursive:true,force:true});cpSync(join(root,name),join(copy.folder,name),{recursive:true});}
  fitGame(copy.folder);console.log(`${side}: ${copy.label}, copied in ${copy.seconds} s.`);
}
/** The first pilot who comes to the scene in both versions, and plays it to its end in both if there is one. */
async function pilotFor(){
  const about={harness,sides:['old','new'].map(side=>[copies[side].label,wanted[side].step,wanted[side].count])},file=join(folder,'film/pilot.json'),kept=json(file);
  if(kept&&!has('again')&&JSON.stringify(kept.about)===JSON.stringify(about))return kept;
  const starts=[{past:'order',seed:1},{past:'order',seed:2},{past:'ambition',seed:1},{past:'mixed',seed:1},{past:'order',seed:1,put:true}],over=row=>['scene over','success'].includes(row.status);let best=null;
  for(const {put,...start} of starts){
    // Both at once: two flights are the most that may run on this machine.
    const flown=await Promise.all(['old','new'].map(async side=>{const {step,count}=wanted[side],{out}=await linux(copies[side].folder,'tools/review/pair-fly.mjs',JSON.stringify({mission:id,scene:step,count,...start,...(put&&{from:step}),label:copies[side].label}));try{return JSON.parse(out.trim().split('\n').at(-1));}catch{return {reached:false,why:'the flight broke off'};}}));
    const row={about,start,put:!!put,old:flown[0],new:flown[1]};for(const side of ['old','new'])console.log(`  ${start.past}, seed ${start.seed}${put?', put there':''}, ${side}: ${row[side].reached?`${row[side].status} after ${row[side].seconds} s (${row[side].steps.join(', ')})`:'not reached: '+row[side].why}`);
    if(stopped)return null;
    if(flown.every(one=>one.reached)){best=row;if(flown.every(over)){break;}}
  }
  if(best)save(file,best);return best;
}
async function filmed(side,pilot){
  const {step,count}=wanted[side],copy=copies[side],about={label:copy.label,harness,step,count,start:pilot.start,put:pilot.put},at=join(filmOf(side),'.tmp/mission-review',id,'scenes',step),made=join(filmOf(side),'made.json');
  if(!has('again')&&JSON.stringify(json(made)?.about)===JSON.stringify(about)&&existsSync(join(at,'frames/film.json')))return true;
  rmSync(made,{force:true});
  // The flight that is filmed must be the pilot's who was chosen, and not the last one tried.
  const last=json(join(at,'flights/fighter.json')),there=last?.steps&&last.label===copy.label+'-'+harnessHash()&&last.past===pilot.start.past&&last.seed===pilot.start.seed&&!!last.job.scene.from===pilot.put&&last.job.scene.count===count;
  const again=there?{code:0}:await linux(copy.folder,'tools/review/pair-fly.mjs',JSON.stringify({mission:id,scene:step,count,...pilot.start,...(pilot.put&&{from:step}),label:copy.label}));if(again.code)return false;
  const flown=await linux(copy.folder,'tools/review/record.mjs',id,step,String(count));console.log(flown.out.trim());if(flown.code)return false;
  writeFileSync(join(at,'recording/places.json'),'[]'); // a pair shows the scene, not its places from all sides
  const film=await run(copy.folder,process.execPath,['tools/review/packet.mjs',id,String(port),'--keep-recording','--scene',step,'--scenes',String(count)]);
  for(const name of ['recording','packet','flights','saves'])rmSync(join(at,name),{recursive:true,force:true});for(const name of readdirSync(at))if(/^recorded-\d+\.json$/.test(name)){const {status,seconds}=json(join(at,name));save(join(at,name),{status,seconds});}
  if(film.code){console.error(film.out);return false;}
  const status=readdirSync(at).filter(name=>/^recorded-\d+\.json$/.test(name)).map(name=>json(join(at,name)).status).at(-1);
  save(made,{about,status,at});console.log(`${side}: filmed, ${status}.`);return true;
}
async function together(key){
  const sides={};for(const side of ['old','new']){const made=json(join(filmOf(side),'made.json'));if(!made){console.error(`There is no film of the ${side} version yet.`);return 1;}
    const film=json(join(made.at,'frames/film.json'));sides[side]={film,frames:join(made.at,'frames'),steps:stepsOf(json(join(made.at,'for-the-judge/timing.json')),film.seconds),made};}
  const secrets=['old','new'].flatMap(side=>[sides[side].made.about.label,sides[side].made.about.label.slice(0,7),key[side]?.source??wanted[side].source]).filter(text=>/\d|[\\/]/.test(text??''));
  const page=await launchEdge({name:'mission-pair',outDir:folder,width:640,height:360});
  try{await page.goto('about:blank');
    const tell=side=>({source:key[side]?.source??wanted[side].source,label:sides[side].made.about.label,step:sides[side].made.about.step,ended:sides[side].made.status,seconds:sides[side].film.seconds});
    const cost=await makePair({folder,sides,page,limits:json(join(root,'tools/review/limits.json')),secrets,key:{mission:id,scene,pilot:sides.new.made.about.start,...key,old:tell('old'),new:tell('new')}});
    console.log(`For the readers: ${join(folder,'one')} and ${join(folder,'two')}\n  ${cost.moments} moments, one every ${cost.every} s, on ${cost.sheets} sheets, about ${Math.round(cost.tokens/1000)} thousand tokens for each reader.`);
    if(sides.old.made.status!==sides.new.made.status)console.log(`  Careful: the pilot's flight ended differently (old: ${sides.old.made.status}, new: ${sides.new.made.status}). A reader may judge that and not the scene.`);
    return 0;
  }finally{await page.close();}
}
let code=1;
try{
  if(has('flip')){const key=json(join(folder,'key.json'));if(!key)refuse('There is no pair to turn over: '+folder);code=await together(flip(key));}
  else{
    await copyOf('old');await copyOf('new');const pilot=await pilotFor();
    if(!pilot)console.error('No pilot came to the scene in both versions. If the older one has other steps there, name one with --before-scene.');
    else{code=0;for(const side of ['old','new'])if(!code&&(!only||only===(side==='old'?'before':'after')))code=await filmed(side,pilot)?0:1;if(!code&&!only)code=await together(toss());}
  }
}catch(error){console.error(String(error.stack??error));code=1;}
finally{for(const copy of Object.values(copies))removeCopy(copy.folder);}
process.exit(stopped?130:code);
