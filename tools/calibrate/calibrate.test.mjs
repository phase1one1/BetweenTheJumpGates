import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {answersOf,fightsOf,fromStart,fullOf,isStory,keyOf,reject,rowsOf} from './log.mjs';
import {fromVitals,ownerNumbers,place} from './owner-numbers.mjs';
import {findRevision} from './versions.mjs';
import {frozen,hold} from './split.mjs';
import {exportsOf} from './older.mjs';
import {pilotNumbers} from './gather.mjs';
import {copyOf} from '../playtest/revisions.mjs';
import {median} from '../playtest/shared.mjs';
import {otherRoad,paceSetBy,rankCorrelation,scoreFlights,scoreSteps,stepsOf} from './score.mjs';

const at=seconds=>new Date(Date.UTC(2026,11,20,12,0,seconds)).toISOString(),before=seconds=>new Date(Date.UTC(2026,11,5,12,0,seconds)).toISOString();
const node=(nodeId,seconds,more={})=>({nodeId,seconds,deadAirSeconds:seconds/2,firstContactSeconds:null,outcome:'success',...more});
const mission=(time,nodes,more={})=>({time,save:'s',missionId:'ch1-x',version:3,runId:'mission-1-ch1-x',outcome:'success',totalSeconds:nodes.reduce((sum,row)=>sum+row.seconds,0),nodes,...more});
const fight=(time,seconds,more={})=>({time,save:'s',kind:'combat',ship:'aurora-a',hull:'aurora',seconds,kills:0,died:false,taken:{total:0},healthStart:200,healthEnd:200,...more});
const definition={start:'ask',nodes:{ask:{title:'Ask',objective:{type:'choice'},choices:[{label:'No',next:'home'},{label:'Yes',next:'gate'}]},gate:{title:'Gate',objective:{type:'escort'},timeout:100,onSuccess:'fork'},
  fork:{title:'Fork',objective:{type:'choice'},choices:[{label:'Left',next:'left'},{label:'Right',next:'right'}]},left:{title:'Left',objective:{type:'dock'},onSuccess:'home'},right:{title:'Right',objective:{type:'scan'},onSuccess:'home'},home:{title:'Home',objective:{type:'choice'},choices:[{label:'Done',next:'success'}]}}};

test('the log: half a last line is skipped, automated rows and contracts are no story flights',()=>{
  const rows=rowsOf(JSON.stringify(mission(at(300),[node('gate',90)]))+'\n{"time":"2026');assert.equal(rows.length,1);assert.ok(isStory(rows[0]));
  assert.ok(!isStory({...rows[0],runId:'socket-review-4'}));assert.ok(!isStory({...rows[0],missionId:'contract-intercept-station-3'}));assert.ok(!isStory(fight(at(1),2)));
  assert.equal(keyOf(rows[0]),'20261220-1205-ch1-x');
});
test('a skip, a flight that was given up and an unknown ship are left out, each with its reason',()=>{
  const row=mission(at(300),[node('gate',90)]);assert.equal(reject(row,'aurora-a'),null);assert.match(reject({...row,totalSeconds:3},'aurora-a'),/skip/);assert.match(reject({...row,outcome:'abandoned'},'aurora-a'),/given up/);assert.match(reject(row,null),/ship/);
});
test('fights join a flight by their mission, and before 12 December by time and ship',()=>{
  const row=mission(at(300),[node('gate',100),node('left',50)]),tag={mission:{id:'ch1-x',node:'gate'}};
  const all=[row,fight(at(200),20,tag),fight(at(210),5,{ship:'meridian-b',mission:{id:'contract-1',node:'x'}}),fight(at(220),5,{mission:null}),fight(at(100),5,tag)];
  const found=fightsOf(row,all);assert.equal(found.ship,'aurora-a');assert.equal(found.fights.length,1,'the other mission, the untagged one and the one before the flight stay out');
  const old=mission(before(300),[node('gate',100),node('left',50)]),two=fightsOf(old,[old,fight(before(200),20),fight(before(260),9),fight(before(230),3,{ship:'meridian-b',hull:'meridian'})]);
  assert.equal(two.fights.length,2);assert.equal(two.others,1,'the second person’s fight is not the pilot’s');
});
test('without a fight the ship comes from the fights near it, unless two hulls were out',()=>{
  const row=mission(at(300),[node('gate',90)]);assert.deepEqual([fightsOf(row,[row,fight(at(900),5)]).ship,fightsOf(row,[row,fight(at(900),5)]).from],['aurora-a','a fight near it']);
  assert.equal(fightsOf(row,[row,fight(at(900),5),fight(at(950),5,{ship:'m',hull:'meridian'})]).ship,null);assert.equal(fightsOf(row,[row,fight('2026-12-20T18:00:00.000Z',5)]).ship,null);
});
test('the answers of a flight are read from its steps, over a step too short for the log',()=>{
  assert.deepEqual(answersOf([node('gate',50),node('right',5),node('home',9)],definition),['Yes','Right','Done']);
  assert.deepEqual(answersOf([node('ask',5),node('gate',50),node('fork',9),node('left',5),node('home',9)],definition),['Yes','Left','Done']);
  assert.ok(fromStart([node('gate',50)],definition));assert.ok(fromStart([node('ask',50)],definition));assert.ok(!fromStart([node('left',50)],definition),'the log began in the middle');
});
test('ownerNumbers: health, deaths and wards go to the step the fight began in',()=>{
  const row=mission(at(300),[node('gate',100),node('home',50)]),fights=[fight(at(200),20,{taken:{total:50},healthMin:.7,ward:{healthStart:100,healthEnd:40,lost:false},mission:{id:'ch1-x',node:'gate'}}),fight(at(240),5,{taken:{total:150},died:true,healthMin:.1,mission:{id:'ch1-x',node:'home'}})];
  const out=ownerNumbers(row,fights,{definition}),[gate,home]=out.steps;
  assert.deepEqual([gate.lost,gate.least,gate.deaths,gate.ward,gate.clock,gate.kind,gate.title],[.25,.7,0,.4,0,'escort','Gate']);
  assert.deepEqual([home.lost,home.least,home.deaths,home.ward,home.clock],[.75,0,1,null,null]);assert.deepEqual([out.deaths,out.lost,out.seconds,out.status,out.usable,out.why],[1,1,150,'success',true,null]);
});
test('ownerNumbers: what the log does not hold is null, not 0',()=>{
  const step=ownerNumbers(mission(at(300),[node('gate',50)]),[fight(at(280),5,{taken:{total:20}})]).steps[0];
  assert.deepEqual([step.waits,step.stuck,step.least,step.ward,step.clock,step.title],[null,null,null,null,null,null]);assert.equal(step.lost,.1);
  const early=ownerNumbers(mission('2026-11-28T19:00:00.000Z',[node('gate',50)]),[]);assert.deepEqual([early.deaths,early.lost,early.steps[0].lost],[null,null,null],'fights were not written yet');
  assert.equal(ownerNumbers(mission(at(300),[node('gate',50)]),[]).steps[0].lost,0);
});
test('fights without a step are placed by the time they began',()=>{
  const row=mission(before(300),[node('gate',100),node('left',30),node('home',20)]),first=fight(before(190),20),later=fight(before(275),10);
  assert.deepEqual([...place(row,[first,later])].map(([step,list])=>[step,list.length]),[['gate',1],['left',1]]);
});
test('health from the samples of a flight, where they exist',()=>{
  const rows=fromVitals([{at:0,health:1,ward:null},{at:1,health:.8,ward:.9},{at:2,health:.9,ward:.5},{at:3,health:.4,ward:.6}],[{node:'a',at:0,until:3},{node:'b',at:3,until:9}]);
  assert.deepEqual(rows,[{step:'a',lost:.2,least:.8,ward:.5},{step:'b',lost:0,least:.4,ward:.6}]);
  const run={mission:'ch1-x',version:3,seconds:4,deaths:0,steps:[{at:0,node:'gate'},{at:3,node:'home'}],vitals:[{at:0,health:1},{at:1,health:.5},{at:3,health:.5}],mistakes:[{what:'hovers',step:'gate',at:1,until:3}]};
  const out=pilotNumbers(run,[],{definition,ship:'aurora-a'});assert.deepEqual([out.status,out.steps[0].least,out.steps[0].lostAll,out.steps[0].stuck,out.steps[1].cut],['unfinished',.5,.5,2,true]);
});
test('the game of a flight is the newest commit before it with that version',async()=>{
  const commits=[[1,'a',1],[2,'b',2],[3,'c',2],[4,'d',3]].map(([day,hash,version])=>({hash,version,at:Date.parse(`2026-12-0${day}T00:00:00Z`)/1000})),versionAt=async hash=>commits.find(row=>row.hash===hash).version,find=(version,time)=>findRevision({mission:'m',version,time},commits,versionAt);
  assert.deepEqual(await find(2,'2026-12-05T00:00:00Z'),{hash:'c',note:null});assert.deepEqual(await find(2,'2026-12-02T12:00:00Z'),{hash:'b',note:null});
  assert.equal((await find(3,'2026-12-03T12:00:00Z')).note,'committed only after the flight');assert.match((await find(9,'2026-12-05T00:00:00Z')).why,/no commit/);
});
test('whole missions are held out, a third of the flights or a little more, always the same ones',()=>{
  const flights=['a','b','c','d','e','f'].flatMap((name,i)=>Array.from({length:i+1},()=>({mission:name}))),held=hold(flights),count=flights.filter(row=>held.includes(row.mission)).length;
  assert.ok(count>=flights.length/3&&count<flights.length/3+6);assert.deepEqual(hold([...flights].reverse()),held);
  const split=frozen();if(!split)return; // the public copy has no split.json (scripts/publish-public.mjs)
  assert.deepEqual(hold(split.flights.filter(row=>!row.why)),split.held,'the frozen file follows the rule');
  for(const row of split.flights)assert.equal(row.part,row.why?null:split.held.includes(row.mission)?'held':'work');
});
test('the rank correlation knows order, the reverse, ties and too little data',()=>{
  assert.equal(rankCorrelation([[1,10],[2,20],[3,30],[4,40],[5,99]]),1);assert.equal(rankCorrelation([[1,5],[2,4],[3,3],[4,2],[5,1]]),-1);assert.equal(rankCorrelation([[1,1],[2,2]]),null);assert.equal(rankCorrelation([[1,7],[2,7],[3,7],[4,7],[5,7]]),null);
  assert.ok(Math.abs(rankCorrelation([[1,1],[2,1],[3,2],[4,2],[5,3]])-.9487)<.001);assert.equal(median([3,null,1]),2);assert.equal(median([]),null);
});
const flight=(name,person,pilots,more={})=>({flight:{mission:name,key:name,...more},person:{status:'success',deaths:0,seconds:person.reduce((sum,value)=>sum+value,0),steps:person.map((seconds,i)=>({step:'n'+i,kind:'escort',seconds,quiet:1,lost:0}))},
  pilots:pilots.map(list=>({status:'success',deaths:0,seconds:list.reduce((sum,value)=>sum+value,0),steps:list.map((seconds,i)=>({step:'n'+i,seconds,quiet:1,lost:0}))}))});
test('the score: hits, the guess from other missions only, steps nobody reached, steps left out',()=>{
  const rows=[flight('m1',[100,10],[[90,300],[110,310]]),flight('m2',[40,400,50],[[41,90]]),flight('m3',[20],[[21]],{begins:'n0'})];rows[1].person.steps[1].quiet=350;
  const steps=rows.flatMap(stepsOf),score=scoreSteps(steps,'seconds');
  assert.deepEqual(steps.map(row=>row.left),[null,null,null,'away',null,'begun before the log']);
  assert.deepEqual(score.rows.map(row=>[row.mission,row.step,row.hit]),[['m1','n0',true],['m1','n1',false],['m2','n0',true]],'a step the pilots never reached is not scored');
  assert.equal(score.rows[0].guess,45,'the median of the steps of m2 that count');assert.equal(score.rows[2].guess,55,'and of m1 for m2');
});
test('whole flights: outcome by most of the seeds, deaths within the seeds, no length for a flight seen in part',()=>{
  const rows=[flight('m1',[100],[[90],[110],[95]]),flight('m2',[50],[[400]]),flight('m3',[20],[[21]],{begins:'n0'})];rows[0].pilots[0].status='failure';rows[0].person.deaths=2;rows[1].pilots[0].status='unfinished';
  const out=scoreFlights(rows);assert.deepEqual([out.outcome.n,out.outcome.hit],[3,2/3]);assert.deepEqual([out.deaths.n,out.deaths.hit],[1,0]);assert.deepEqual([out.seconds.n,out.seconds.hit],[1,1]);
});
test('pilots on another story branch are told from pilots who failed on the same one',()=>{
  const row=flight('m1',[100,10],[[90]]);assert.ok(!otherRoad(row));row.pilots[0].steps[0].step='elsewhere';assert.ok(otherRoad(row));row.pilots[0].status='unfinished';assert.ok(!otherRoad(row),'it may only have been stuck before it got there');
  assert.deepEqual(['wait','travel','escort'].map(kind=>paceSetBy({kind})),['clock','ride','pilot']);
});
test('a game can be copied out of a folder with spaces in its name, as the main checkout has them',{skip:process.platform==='win32'&&'the copy is made with sh and tar'},()=>{
  const place=mkdtempSync(join(tmpdir(),'cal-')),from=join(place,'a game 5');
  try{
    for(const [path,text] of [['apps/server/main.mjs','function createFlightRoom(){}'],['packages/sim/benchmark-loadouts.mjs',''],['content/one.mjs','1'],['tools/reports/one.mjs','1'],['package.json','{}']]){mkdirSync(join(from,path,'..'),{recursive:true});writeFileSync(join(from,path),text);}
    const copy=copyOf(from,join(place,'to'));assert.equal(readFileSync(join(copy,'content/one.mjs'),'utf8'),'1');assert.match(readFileSync(join(copy,'apps/server/main.mjs'),'utf8'),/^export function createFlightRoom/);assert.ok(existsSync(join(copy,'tools/playtest/made-from.txt')));
  }finally{rmSync(place,{recursive:true,force:true});}
});
test('the names a module exports are found however they are written',()=>{
  const folder=mkdtempSync(join(tmpdir(),'b5-cal-'));mkdirSync(folder,{recursive:true});writeFileSync(join(folder,'a.mjs'),"export const one=1,two=()=>2;\nexport async function three(){}\nconst x=4;export {x as four};\nexport * from './b.mjs';\nexport const {five,six:seven}=y;");writeFileSync(join(folder,'b.mjs'),'export class Eight{}');
  const names=exportsOf(join(folder,'a.mjs'));rmSync(folder,{recursive:true,force:true});for(const name of ['one','two','three','four','five','seven','Eight'])assert.ok(names.has(name),name);
});
test('felt.json: the owner’s words, each with a date, a known kind and nothing invented',()=>{
  const {rows,kinds}=JSON.parse(readFileSync(new URL('felt.json',import.meta.url),'utf8'));
  for(const row of rows){assert.match(row.date,/^2026-\d\d-\d\d$/);assert.ok(kinds.includes(row.kind),row.kind);assert.ok(row.quotes.length||row.summary,'words or their sense');}
});
