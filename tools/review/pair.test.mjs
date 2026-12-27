import assert from 'node:assert/strict';
import test from 'node:test';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {choose,flip,layOut,leaks,makePair,MOST,rowsOf,sideBySide,stepsOf,toss} from './pair.mjs';
import {answerIn,judge,verdictOf} from './pair-verdict.mjs';
import limits from './limits.json' with {type:'json'};

const steps=(...rows)=>rows.map(([step,from,to])=>({step,from,to})),film=(seconds,name,more=()=>[])=>({seconds,moments:Array.from({length:Math.floor(seconds/5)},(_,i)=>({at:5*(i+1),file:`${name}-${5*(i+1)}.jpg`,more:more(i)}))});
const folderFor=t=>{const folder=mkdtempSync(join(tmpdir(),'b5-pair-'));t.after(()=>rmSync(folder,{recursive:true,force:true}));return folder;};
const says=(prefer,sure)=>`Some reasons, at 0:35.\n\n${JSON.stringify({prefer,sure})}\n`;

test('the coin gives both readers the same pair with the letters exchanged',()=>{
  for(const coin of [0,1]){const key=toss(coin);
    for(const reader of ['one','two'])assert.deepEqual(Object.values(key[reader]).sort(),['new','old']);
    assert.notEqual(key.one.A,key.two.A);assert.equal(flip(key).one.A,key.two.A);assert.deepEqual(flip(flip(key)),key);}
  assert.notDeepEqual(toss(0),toss(1));assert.equal(new Set(Array.from({length:60},()=>toss().one.A)).size,2,'the coin has two sides');
});
test('the verdict undoes the coin, whichever way it fell',()=>{
  for(const coin of [0,1]){const key=toss(coin),letter=(reader,version)=>Object.keys(key[reader]).find(name=>key[reader][name]===version);
    const ask=(...rows)=>judge(rows.map(([reader,version,sure])=>({reader,name:reader+'.txt',text:says(version==='none'?'none':letter(reader,version),sure)})),key).verdict;
    assert.equal(ask(['one','new',4],['two','new',3]),'new');assert.equal(ask(['one','old',4],['two','old',5]),'old');assert.equal(ask(['one','none',4],['two','none',4]),'no difference');
    assert.equal(ask(['one','new',4],['two','old',4]),'readers disagree');assert.equal(ask(['one','new',5],['two','none',4]),'readers disagree');
    assert.equal(ask(['one','new',5],['two','new',2]),'not known','a doubtful reader is not outvoted');assert.equal(ask(['one','new',5]),'not known');
    assert.equal(ask(['one','new',5],['one','new',5]),'not known','both saw it in the same order');}
  const same=judge(['one','two'].map(reader=>({reader,name:reader,text:says('A',5)})),toss(0));assert.equal(same.verdict,'readers disagree');assert.match(same.why,/the one called A/);
});
test('only the last verdict in an answer counts, and a broken one is none',()=>{
  assert.deepEqual(answerIn('{"prefer":"A","sure":5}\nOn second thoughts:\n`{"prefer": "none", "sure": 3}`'),{prefer:'none',sure:3});
  for(const text of ['I prefer A.','{"prefer":"C","sure":4}','{"prefer":"A","sure":7}','{"prefer":"A"}','{"prefer":A,"sure":4}'])assert.equal(answerIn(text),null,text);
});
test('a step stands beside itself, and a rebuilt one beside what took its place',()=>{
  const old=steps(['',0,6],['blockade',6,37],['landing',37,81]),now=steps(['',0,6],['lift',6,110],['landing',110,151]);
  assert.deepEqual(sideBySide(old,now),[{a:{from:0,to:6},b:{from:0,to:6}},{a:{from:6,to:37},b:{from:6,to:110}},{a:{from:37,to:81},b:{from:110,to:151}}]);
  assert.deepEqual(sideBySide(steps(['x',0,9]),steps(['x',0,9],['y',9,20])).at(-1),{a:null,b:{from:9,to:20}});
  const rows=rowsOf({...film(80,'o'),steps:old},{...film(150,'n'),steps:now}),stepOf=(list,at)=>list.find(row=>at>=row.from&&at<row.to).step;
  for(const {a,b} of rows)if(a&&b)assert.equal(stepOf(old,a.at)==='landing',stepOf(now,b.at)==='landing');
  for(const side of ['a','b']){const shown=rows.map(row=>row[side]).filter(Boolean);assert.equal(new Set(shown).size,shown.length,'no picture twice');assert.deepEqual(shown,[...shown].sort((x,y)=>x.at-y.at),'in order');}
  assert.equal(rows.filter(row=>row.a).length,16);assert.equal(rows.filter(row=>row.b).length,30,'nothing of a short scene is left out');
});
test('a long scene is thinned the same way on both sides, within the limits',()=>{
  const three=()=>['x.jpg','y.jpg'],a={...film(600,'a',three),steps:steps(['s',0,601])},b={...film(300,'b',three),steps:steps(['s',0,301])},{rows,every,scale}=choose(a,b,{most:MOST,budget:limits.readerTokens});
  assert.ok(rows.length<=MOST&&every>1);const gap=side=>{const at=rows.map(row=>row[side]?.at).filter(Boolean);return at[1]-at[0];};assert.equal(gap('a'),gap('b'));
  assert.ok(choose(a,b,{most:MOST,budget:9000}).rows.length<rows.length,'a smaller budget gets fewer pictures');
  for(const sheet of layOut(rows,scale)){assert.ok(sheet.height<=880);for(const frame of sheet.frames)assert.ok(frame.x+frame.w<=sheet.width&&frame.y+18+frame.h<=sheet.height&&(frame.side==='A')===(frame.x<sheet.width/2));}
});
test('the steps cover the whole film',()=>{
  assert.deepEqual(stepsOf([{step:'lift',from:6,seconds:50},{step:'landing',from:56,seconds:40}],99),steps(['',0,6],['lift',6,56],['landing',56,100]));
});

const words=text=>[{at:5,parts:[['objective',text]],marks:[]}],side=(folder,name,text,seconds)=>{const frames=join(folder,'film-'+name);mkdirSync(frames,{recursive:true});const row={...film(seconds,name),words:words(text),radio:[{at:7,text:'Open channel They fire on the old city, as before.'}],controls:'W: faster'};for(const moment of row.moments)writeFileSync(join(frames,moment.file),name);return {film:row,frames,steps:steps(['s',0,seconds+1])};};
const page={js:async()=>Buffer.from('sheet').toString('base64')}; // the browser only draws
test('nothing a reader gets says which version is which',async t=>{
  const folder=folderFor(t),secrets=['366409a3','366409a','C:\\Games\\b5\\fun'],make=(old,now)=>makePair({folder,page,limits,secrets,key:{...toss(0),old:{source:'366409a3'}},sides:{old:side(folder,'old',old,40),new:side(folder,'new',now,60)}});
  await make('Wait here','Guard the ships');
  for(const reader of ['one','two']){
    const at=join(folder,reader),names=readdirSync(at);assert.ok(names.includes('pair-01.jpg')&&names.includes('words-A.txt')&&!names.includes('key.json'));assert.deepEqual(leaks({files:names,secrets}),[]);
    for(const name of names.filter(name=>/txt$/.test(name)))assert.doesNotMatch(readFileSync(join(at,name),'utf8'),/366409a|version|film-|revision/i);
  }
  const read=(reader,letter)=>readFileSync(join(folder,reader,`words-${letter}.txt`),'utf8');assert.match(read('one','A'),/Wait here/);assert.match(read('two','B'),/Wait here/);assert.match(read('two','A'),/Guard the ships/);
  await assert.rejects(make('Wait here','Build 366409a3'),/could tell the versions apart/);
});
test('a tell is found wherever it stands',()=>{
  assert.deepEqual(leaks({files:['pair-01.jpg','words-A.txt','read-me-first.txt'],own:['A and B are names.'],game:['The new Regent, before the war of 2262']}),[]);
  assert.ok(leaks({files:['old.jpg']}).length);assert.ok(leaks({files:[],own:['B is the new one']}).length);assert.ok(leaks({files:[],game:['Version 19']}).length);assert.ok(leaks({files:[],game:['2026-12-26']}).length);
});
test('answers to one order are never judged by the key of the other',async t=>{
  const folder=folderFor(t),sides={old:side(folder,'old','Wait',40),new:side(folder,'new','Guard',40)},key=toss(1);await makePair({folder,page,limits,sides,secrets:[],key});
  for(const reader of ['one','two'])writeFileSync(join(folder,'answers',reader+'.txt'),says(Object.keys(key[reader]).find(letter=>key[reader][letter]==='new'),4));
  assert.equal(verdictOf(folder).verdict,'new');
  await makePair({folder,page,limits,sides,secrets:[],key:flip(key)});assert.equal(verdictOf(folder).verdict,'not known');assert.ok(existsSync(join(folder,'key.json')));
});
