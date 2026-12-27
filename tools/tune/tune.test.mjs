// The tuning loop without flying: what may move in the real missions, the judge, the search on built flights, and what it may not write.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {validateMissionDefinitions} from '../../packages/sim/mission-graph.mjs';
import limits from '../review/limits.json' with {type:'json'};
import {byLuck,gainOf,isCleared,worseThan} from './judge.mjs';
import {applyChanges} from './apply.mjs';
import {homeOf,oneNumber,put,putCopy,putNumbers} from './guard.mjs';
import {flightOf,goalOf,targetFrom,targetsIn} from './measure.mjs';
import {resultPage} from './report.mjs';
import {SEEDS,between,proposalsFor,tune} from './search.mjs';
import {changesFor,isDangerous,patched,settingsOf,toldIn,together,wordsEnd} from './settings.mjs';

const byId=id=>missionDefinitions.find(row=>row.id===id),here=fileURLToPath(new URL('.',import.meta.url));
const numbersIn=(value,path=[],found=new Map())=>{if(typeof value==='number')found.set(path.join('.'),value);else if(value&&typeof value==='object')for(const [key,child] of Object.entries(value))numbersIn(child,[...path,key],found);return found;};

// --- the settings, on every real mission ---
test('every movable number of every mission is a number of the definition, with limits around it that never reach zero',()=>{
  let count=0;
  for(const definition of missionDefinitions){
    const {movable,fixed}=settingsOf(definition),ids=movable.map(row=>row.id);assert.equal(new Set(ids).size,ids.length,definition.id+' names two settings alike');
    for(const row of movable){count++;
      assert.ok(row.low>0&&row.low<=row.value&&row.value<=row.high&&row.low<row.high,definition.id+' '+row.id);
      if(row.whole)assert.ok(Number.isInteger(row.low)&&Number.isInteger(row.high),row.id);if(row.kind==='count')assert.ok(row.low>=1);
      assert.ok(['pace','difficulty'].includes(row.tag));
      for(const value of [row.low,row.high]){const before=numbersIn(definition),after=numbersIn(patched(definition,changesFor(row,value))),moved=[...after].filter(([path,is])=>before.get(path)!==is);
        assert.equal(after.size,before.size);assert.ok(moved.length<=(row.path?1:3)*(1+(row.also?.length??0)),row.id+' moves more than itself');assert.deepEqual(Object.keys(patched(definition,changesFor(row,value)).nodes),Object.keys(definition.nodes));}
    }
    for(const row of fixed)assert.ok(row.why&&definition.nodes[row.step],definition.id);
  }
  assert.ok(count>200,`only ${count} movable numbers were found`);
});
test('a wait is never cut before its last line has begun',()=>{
  let waits=0;
  for(const definition of missionDefinitions)for(const row of settingsOf(definition).movable.filter(row=>['wait','hold'].includes(row.kind)&&row.path.at(-1)==='seconds')){waits++;assert.ok(row.low>=Math.min(row.value,wordsEnd(definition.nodes[row.step],row.value)),definition.id+' '+row.id);}
  assert.ok(waits>10);
});
test('only a step in which nothing can go wrong has numbers of pace',()=>{
  for(const definition of missionDefinitions)for(const row of settingsOf(definition).movable)if(row.tag==='pace'){assert.ok(['wait','hold','distance'].includes(row.kind));assert.equal(isDangerous(definition,row.step),false);assert.equal(definition.nodes[row.step].timeout,undefined);}
  assert.ok(missionDefinitions.some(definition=>settingsOf(definition).movable.some(row=>row.tag==='pace')));
  assert.ok(settingsOf(byId('side-mars-air')).movable.filter(row=>row.step==='crossing').every(row=>row.tag==='difficulty'));
});
test('a number the player is told is known as such, in figures and in words',()=>{
  assert.match(settingsOf(byId('side-kindness')).movable.find(row=>row.id==='dark/hold').said,/45 seconds/);
  assert.match(toldIn({alert:'Clear the route within seven minutes.'},420,'s'),/seven minutes/);
  assert.equal(toldIn({alert:'Clear the route within seven minutes.'},300,'s'),undefined);
  assert.match(toldIn({instruction:'Stay within 1,500 m of the marker.'},1500,'m'),/1,500/);
});
test('a patch changes numbers and nothing else',()=>{
  const definition=byId('side-kindness');
  assert.throws(()=>patched(definition,[{path:['nodes','dark','instruction'],value:3}]),/not a number/);
  assert.throws(()=>patched(definition,[{path:['nodes','nowhere','timeout'],value:3}]),/not a number/);
  assert.throws(()=>patched(definition,[{path:['nodes','dark','objective','seconds'],value:'x'}]),/not a number/);
  const changed=patched(definition,[{path:['nodes','dark','objective','seconds'],value:44}]);assert.equal(changed.nodes.dark.objective.seconds,44);assert.equal(definition.nodes.dark.objective.seconds,45);
  assert.deepEqual(together([{path:['a'],value:1}],[{path:['a'],value:2},{path:['b'],value:3}]),[{path:['a'],value:2},{path:['b'],value:3}]);
  validateMissionDefinitions(missionDefinitions.map(row=>row===definition?changed:row));
});

// --- the judge ---
const step=(name,more={})=>({step:name,title:name,ended:'done',seconds:30,lost:.1,least:.8,deaths:0,ward:null,clock:null,waits:0,still:5,travel:10,...more});
const flight=(steps,more={})=>({seed:1,player:'fighter',usable:true,why:null,status:'success',won:true,seconds:100,deaths:0,least:.8,steps,findings:[],...more});
const three=(name,rows)=>rows.map((more,i)=>flight([step(name,more)],{seed:i+1}));
test('better means better by more than one flight differs from another',()=>{
  const target={what:'waits',step:'a',goal:20},was=three('a',[{waits:60},{waits:50},{waits:70}]);
  assert.equal(gainOf(was,three('a',[{waits:45},{waits:40},{waits:50}]),target).better,false,'15 s better, and 20 s between the flights');
  assert.equal(gainOf(was,three('a',[{waits:15},{waits:12},{waits:18}]),target).better,true);
  assert.equal(gainOf(was,[],target).better,false);
  assert.equal(isCleared(three('a',[{waits:15},{waits:12},{waits:21}]),target),false,'good enough is good enough in every flight');
});
test('a yes or no has to be more than luck',()=>{
  assert.ok(Math.abs(byLuck(3,3,0,3)-.05)<1e-9);assert.ok(byLuck(3,3,1,3)>.1);
  const target={what:'done',step:'a',goal:1},lost=three('a',[{ended:'failed'},{ended:'failed'},{ended:'failed'}]);
  assert.equal(gainOf(lost,three('a',[{},{},{}]),target).better,true);assert.equal(gainOf(lost,three('a',[{},{},{ended:'failed'}]),target).better,false);
  assert.equal(isCleared(three('a',[{clock:.05},{clock:.3},{clock:.3}]),target),false,'done with nothing to spare is not good enough');
});
test('a flight that says nothing about the mission is not counted',()=>{
  const target={what:'done',step:'a',goal:1},rows=three('a',[{},{},{ended:'failed'}]);rows[2].usable=false;assert.equal(isCleared(rows,target),true);
});
test('what else got worse is noticed: health, length, endings, findings',()=>{
  const was=three('a',[{},{},{}]);const worse=after=>worseThan(was,after).worse.join(' ');
  assert.equal(worse(three('a',[{seconds:35},{seconds:36},{seconds:34}])),'');
  assert.match(worse(three('a',[{seconds:60},{seconds:61},{seconds:62}])),/takes longer/);
  assert.match(worse(three('a',[{least:.4},{least:.5},{least:.45}])),/leaves less health/);
  assert.match(worse(three('a',[{ended:'failed'},{},{}])),/done less often/);
  assert.match(worse(three('a',[{},{},{}]).map(row=>({...row,won:false}))),/ends well less often/);
  const found=trusted=>three('a',[{},{},{}]).map(row=>({...row,findings:[{key:'heard/a',step:'a',saw:'a line was lost',trusted}]}));
  assert.match(worse(found(true)),/a line was lost/);assert.equal(worse(found(false)),'','a kind of finding nobody trusts stops nothing');
  assert.equal(worseThan(was,three('a',[{seconds:60},{seconds:61},{seconds:62}]),{what:'seconds',step:'a'}).worse.length,0,'the target is judged by itself');
});

// --- the search, on a made-up mission whose flights are worked out instead of flown ---
const model={id:'made-up',title:'Made up',version:1,start:'wait',nodes:{
  wait:{title:'The wait',instruction:'Wait.',objective:{type:'wait',seconds:80},events:[{id:'line',after:12,trigger:{kind:'elapsed'},effects:[],hail:{text:'A line.'}}],onSuccess:'race'},
  race:{title:'The race',objective:{type:'travel',systemId:'s',position:[0,0,9000],radius:100},timeout:40,onSuccess:'guard',onFailure:'failure'},
  guard:{title:'The guard',enter:[{type:'spawn',group:'bad',systemId:'s',position:[0,0,5000],ships:[{hullId:'x',count:4,toughness:2}],hostile:true,attackGroup:'ward'},{type:'spawn',group:'ward',systemId:'s',position:[0,0,0],ships:[{hullId:'y'}],hostile:false,route:{destination:[0,0,1],speed:100}}],
    objective:{type:'escort',group:'ward',systemId:'s',destination:[0,0,1],radius:9},timeout:400,onSuccess:'success',onFailure:'failure'}}};
/** Flights by rule: the race takes 45 s and a little, the guard costs health by the number of enemies, and an idle pilot loses to two or more. */
function world({spoil=()=>null,idleWins=2,raceTakes=45}={}){
  const calls=[],fly=async(changes,{step:only,seeds,player})=>{
    calls.push({changes,only,seeds,player});const now=patched(model,changes),wait=now.nodes.wait.objective.seconds,limit=now.nodes.race.timeout,count=now.nodes.guard.enter[0].ships[0].count;
    return seeds.map(seed=>{const jitter=seed%3,race=raceTakes+jitter,ok=race<=limit,held=player==='idle'?count<idleWins:count<=5,least=Math.max(.05,1-count*.2);
      const all=[step('wait',{title:'The wait',seconds:wait,waits:wait}),step('race',{title:'The race',seconds:Math.min(race,limit),ended:ok?'done':'failed',clock:ok?1-race/limit:null}),step('guard',{title:'The guard',seconds:100+jitter,ended:held?'done':'failed',least,clock:.7})];
      const steps=only?all.filter(row=>row.step===only):ok?all:all.slice(0,2),won=steps.every(row=>row.ended==='done');
      return flight(steps,{seed,player,won,status:won?'success':'failure',...spoil({steps,wait,limit,count,seed,only})});});};
  return {fly,calls};
}
const search=(options={},more={})=>{const {fly,calls}=world(options),notes=[];return tune({definition:model,settings:settingsOf(model).movable,fly,find:targetsIn,note:row=>notes.push(row),...more}).then(result=>({result,notes,calls}));};
const kept=result=>Object.fromEntries(result.rounds.filter(row=>row.kept).map(row=>[row.setting.id,row.to]));
test('it finds a wait that is too long and a clock nobody can beat, and mends each with the smallest change that will do',async()=>{
  const {result,notes}=await search(),changes=kept(result);
  assert.deepEqual(Object.keys(changes).sort(),['race/limit','wait/wait']);
  assert.ok(changes['wait/wait']<=limits.waitSeconds&&changes['wait/wait']>=15,'at most the limit, and not before its last line has begun');
  assert.ok(changes['race/limit']>=47/.85-1&&changes['race/limit']<80,'time to spare, and not as much as there may be: '+changes['race/limit']);
  assert.ok(notes.some(row=>row.kept)&&notes.some(row=>!row.kept)&&notes.every(row=>row.said&&row.setting&&row.why),'every trial is told, with its reason');
  assert.equal(result.changes.length,2);
});
test('a mission with nothing wrong is left alone, and no change is even tried',async()=>{
  const {result,calls}=await search({raceTakes:20},{base:[{path:['nodes','wait','objective','seconds'],value:18}]});
  assert.deepEqual(result.rounds,[]);assert.equal(result.stopped,'nothing to mend was found');assert.ok(calls.every(call=>call.changes.length===1),'only the mission as it is was flown');
});
test('a named target that is good enough changes nothing',async()=>{
  const {result}=await search({},{target:{what:'waits',step:'wait',goal:100}});assert.equal(result.rounds.length,0);assert.match(result.stopped,/good enough from the start/);
});
test('a gain that harms something else is not kept',async()=>{
  // A shorter wait costs health in the next fight.
  const spoil=({steps,wait})=>wait<80?{steps:steps.map(row=>({...row,least:.2}))}:null,{result,notes}=await search({spoil},{target:{what:'waits',step:'wait',goal:20}});
  assert.deepEqual(kept(result),{});assert.ok(notes.some(row=>row.worse?.some(line=>/less health/.test(line))));
});
test('a gain that does not hold on flights the search had not seen is not kept, nor one that spoils the rest of the mission',async()=>{
  const lucky=({steps,wait,seed})=>seed>100&&wait<80?{steps:steps.map(row=>row.step==='wait'?{...row,waits:80}:row)}:null,target={what:'waits',step:'wait',goal:20};
  const first=await search({spoil:lucky},{target});assert.deepEqual(kept(first.result),{});assert.match(first.result.rounds[0].why,/did not hold/);
  assert.ok(SEEDS.unseen(0).every(seed=>!SEEDS.search.includes(seed)));assert.ok(first.calls.some(call=>call.seeds[0]===SEEDS.unseen(0)[0]));
  const later=({wait,only})=>!only&&wait<80?{won:false,status:'failure'}:null,second=await search({spoil:later,raceTakes:20},{target});
  assert.deepEqual(kept(second.result),{});assert.match(second.result.rounds[0].sure.worse.join(),/ends well less often/);
  // A whole mission in which no flight says anything is no proof that nothing got worse.
  const gone=more=>({wait,only})=>!only&&wait<80?{usable:false,why:'the pilot’s own mistake',...more}:null;
  const third=await search({spoil:gone(),raceTakes:20},{target});assert.deepEqual(kept(third.result),{});assert.match(third.result.rounds[0].sure.why,/could not be compared/);
  const crash=await search({spoil:gone({crashed:true}),raceTakes:20},{target});assert.deepEqual(kept(crash.result),{});assert.match(crash.result.rounds[0].sure.worse.join(),/more flights crash/);
});
test('what was just enough for the flights of the search, and is too little for others, gives way to the next larger change',async()=>{
  const target={what:'done',step:'race',goal:1},slow=({steps,limit,seed})=>seed>100?{steps:steps.map(row=>row.step==='race'&&row.ended==='done'?{...row,clock:1-55/limit}:row)}:null;
  const usual=kept((await search({},{target})).result)['race/limit'],{result,notes}=await search({spoil:slow},{target}),now=kept(result)['race/limit'];
  assert.ok(1-55/usual<.15&&now>usual&&1-55/now>=.15,`${usual}, then ${now}`);assert.ok(notes.some(row=>/no longer good enough/.test(row.said)));
});
test('an escort that a pilot who does nothing would win is never kept',async()=>{
  const target={what:'least',step:'guard',goal:.5},{result,notes}=await search({raceTakes:20,idleWins:3},{target});
  assert.deepEqual(kept(result),{});assert.ok(notes.some(row=>/does nothing wins/.test(row.worse?.join()??'')));
  const other=await search({raceTakes:20,idleWins:0},{target});assert.equal(kept(other.result)['guard/count/bad/0'],2,'the same change stands when he loses');
});
test('where a pilot who does nothing can’t be brought to the escort, nothing is changed there',async()=>{
  const {fly}=world({raceTakes:20,idleWins:0}),blind=async(changes,what)=>(await fly(changes,what)).map(row=>what.player==='idle'?{...row,usable:false,steps:[]}:row);
  const result=await tune({definition:model,settings:settingsOf(model).movable,fly:blind,target:{what:'least',step:'guard',goal:.5}});assert.deepEqual(kept(result),{});
});
test('a step that can’t be flown alone is flown with the whole mission',async()=>{
  const {fly}=world({raceTakes:20}),result=await tune({definition:model,settings:settingsOf(model).movable,target:{what:'waits',step:'wait',goal:20},
    fly:async(changes,what)=>(await fly(changes,what)).map(row=>what.step?{...row,usable:false,steps:[],why:'no way there'}:row)});
  assert.deepEqual(Object.keys(kept(result)),['wait/wait']);
});
test('a search that runs out of time still tells what it had kept, and the same search again goes the same way',async()=>{
  const {fly}=world(),give={definition:model,settings:settingsOf(model).movable,find:targetsIn},whole=await tune({...give,fly}),kept=state=>state?.rounds.some(row=>row.kept);let state=null;
  for(let budget=1;budget<200&&!kept(state);budget++){
    let left=budget;state=null;await tune({...give,done:row=>{state=row;},fly:async(...what)=>{if(left--<=0)throw Error('out of time');return fly(...what);}}).catch(()=>{});
  }
  assert.ok(kept(state));
  assert.deepEqual(state.rounds[0].setting.id,whole.rounds[0].setting.id);assert.deepEqual(state.rounds[0].to,whole.rounds[0].to);
});
test('it stops when nothing was gained twice in a row, and never goes past the limits',async()=>{
  const {result,notes}=await search({spoil:({steps})=>({steps:steps.map(row=>({...row,waits:60,still:60}))}),raceTakes:20});
  assert.deepEqual(kept(result),{});assert.equal(result.stopped,'nothing was gained twice in a row');
  const all=new Map(settingsOf(model).movable.map(row=>[row.id,row]));for(const row of notes)assert.ok(row.to>=all.get(row.setting).low&&row.to<=all.get(row.setting).high,row.setting);
});
test('a change the game refuses is not flown',async()=>{
  const {calls,notes}=await search({},{target:{what:'waits',step:'wait',goal:20},check:changes=>changes.some(row=>row.value<60)?'too short':null});
  assert.ok(calls.every(call=>call.changes.every(row=>row.value>=60)));assert.ok(notes.some(row=>/refuses/.test(row.said)));
});
test('pace is tried before difficulty, and halves are as round as the number',()=>{
  const settings=[{id:'a',kind:'limit',tag:'difficulty',step:'race',value:40,low:20,high:100},{id:'b',kind:'distance',tag:'pace',step:'race',value:9000,low:4500,high:13500}];
  assert.deepEqual(proposalsFor({what:'clock',step:'race'},{definition:model,settings}).map(row=>row.setting.id),['b','a']);
  assert.equal(between({whole:true,unit:'s'},100,39),70);assert.equal(between({whole:true,unit:'ships'},4,2),3);assert.equal(between({whole:true,unit:'ships'},3,2),null);
});

test('the page says what was wrong, what was tried, what won, and that difficulty is only proposed',async()=>{
  const {result}=await search(),{movable,fixed}=settingsOf(model),more={target:null,planted:0,settings:movable,fixed,others:[],spent:{flown:9,wall:1},seconds:90,applied:null,allowed:false,joined:{},complete:true,command:'x'},page=resultPage(model,result,more);
  assert.match(page,/Change the wait of “The wait” from 80 to \d+ s\. Not in the mission file yet/);assert.match(page,/Change the time limit of “The race”.*A proposal only/);
  for(const part of ['The problem.','What was tried.','What won.','What isn’t known','nodes.race.timeout'])assert.ok(page.includes(part),part);
  assert.doesNotMatch(page,/undefined|NaN|\[object/);
  const open=resultPage(model,{rounds:[],changes:[],stopped:'the time was up'},{...more,complete:false});assert.match(open,/The same command goes on/);
});

// --- targets from flights ---
test('targets come out of real rules and limits, the worst first, and a wrong name is told',()=>{
  const definition=byId('ranger-quiet-cargo'),rows=[1,2,3].map(seed=>flight([step('hour',{title:'An hour',waits:90}),step('outbound',{title:'The lane',still:54})],{seed})),found=targetsIn(rows,definition);
  assert.deepEqual(found.map(row=>row.what+'@'+row.step),['waits@hour','still@outbound']);assert.equal(found[0].goal,limits.waitSeconds);
  assert.throws(()=>targetFrom('waits@nowhere',definition),/no flown step/);assert.throws(()=>targetFrom('fun@hour',definition),/A target is/);
  assert.equal(targetFrom('waits@hour=30',definition).goal,30);assert.equal(targetFrom('beyond@hour',definition).what,'done');assert.equal(goalOf('waits',{objective:{type:'wait',seconds:9,position:[0,0,0],radius:9}}),limits.holdSeconds);
});
test('a flight that left no steps is not usable, and says why',()=>{
  const flight=flightOf({player:'fighter',seed:1,status:'not reached',why:'no way'},model);assert.equal(flight.usable,false);assert.equal(flight.why,'no way');
});

// --- what it may not write ---
const sandbox=run=>{const live=mkdtempSync(join(tmpdir(),'b5-tune-guard-'));try{for(const folder of ['content/missions','tools/review','docs'])mkdirSync(join(live,folder),{recursive:true});return run(live);}finally{rmSync(live,{recursive:true,force:true});}};
test('results go to one folder, and nowhere else',()=>sandbox(live=>{
  put(live,join(homeOf(live),'m/result.md'),'x');assert.equal(readFileSync(join(homeOf(live),'m/result.md'),'utf8'),'x');
  for(const path of ['tools/review/limits.json','tools/review/waivers.json','tools/review/ledger.json','tools/review/exam/cases.mjs','AGENTS.md','content/missions/veil.mjs','.tmp/mission-tune/../../AGENTS.md','.tmp/other/x','.tmp/mission-tune'])assert.throws(()=>put(live,join(live,path),'x'),/may not write/,path);
}));
test('of the game it can change one number in a mission file, and no word',()=>sandbox(live=>{
  const file=join(live,'content/missions/a.mjs'),text="export const a={text:'Wait 45 seconds.',seconds:45};\n";writeFileSync(file,text);
  const putNumber=(path,text)=>putNumbers(live,[{path,text}])[0];
  assert.throws(()=>putNumber(file,text.replace('Wait','Stay')),/more than one number/);
  assert.throws(()=>putNumber(file,text.replaceAll('45','40')),/more than one number/);
  assert.throws(()=>putNumber(join(live,'tools/review/limits.json'),'{"waitSeconds":90}'),/only change mission files/);
  assert.equal(readFileSync(file,'utf8'),text);assert.deepEqual(putNumber(file,text.replace('seconds:45','seconds:40')),{at:text.indexOf('45}'),was:45,is:40});
  assert.equal(oneNumber('a:145,','a:15,').was,145,'the whole number, not the digits that differ');assert.equal(oneNumber('b2:1','b3:1'),null,'part of a name is no number');
  for(const [was,is] of [[-20,-55],[-20,55],[0,-5],[5,-5],[-5,0]])assert.deepEqual(oneNumber(`[1,${was},3]`,`[1,${is},3]`),{at:3,was,is});assert.equal(oneNumber('a-20','a-55').was,20,'less twenty');
  assert.throws(()=>putCopy({scratch:live+'/x'},file,'x'),/not in the copy/);
}));
test('a change of several numbers is written whole or not at all',()=>{
  const text="export default {id:'m',version:7,position:[111,-20,333]};\n",scratch=mkdtempSync(join(tmpdir(),'b5-tune-'+process.pid+'-')),folder=join(scratch,'g'),path='content/missions/m.mjs';
  try{sandbox(live=>{
    mkdirSync(join(folder,'content/missions'),{recursive:true});for(const at of [folder,live])writeFileSync(join(at,path),text);
    const load=()=>[Function(readFileSync(join(folder,path),'utf8').replace('export default','return'))()],copy={scratch,folder,dump:()=>JSON.stringify(load())};
    const now=()=>readFileSync(join(live,path),'utf8'),row=text=>({path:join(live,path),text});
    assert.throws(()=>putNumbers(live,[row(text.replace('111','55')),row(text.replace('111','55').replace('id','name'))]),/more than one number/);assert.equal(now(),text);
    const {done}=applyChanges({copy,live,missions:load(),mission:'m',changes:[{path:['position',0],value:55},{path:['position',1],value:20},{path:['position',2],value:160}]});
    assert.equal(done.length,4);assert.equal(now(),text.replace('111,-20,333','55,20,160').replace('7','8'));
  });}finally{rmSync(scratch,{recursive:true,force:true});}
});
test('no other file of the loop can write at all',()=>{
  for(const name of readdirSync(here).filter(name=>name.endsWith('.mjs')&&!name.endsWith('.test.mjs')&&!['guard.mjs','copy.mjs'].includes(name)))assert.doesNotMatch(readFileSync(join(here,name),'utf8'),/writeFile|appendFile|createWriteStream|rename|unlink|rmSync|copyFile|cpSync/,name);
});
