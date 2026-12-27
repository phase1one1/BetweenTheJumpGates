import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {dirname,relative,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {openSeat} from './seat.mjs';
import {createMissionPlayer,heldPlace,namedByJob} from './mission-player.mjs';
import {FOR_MISSIONS} from './senses.mjs';
import {planRoutes,forkAnswers} from './mission-routes.mjs';
import {aftermath,differs,payoffs,payoffSeen,planForks,planPayoffs} from './forks.mjs';
import {goodsWords,nextShop} from './errands.mjs';
import {around,lightGun,wantedAlive} from './hands.mjs';
import {harnessHash,hashedFiles,labelsOf} from './version.mjs';
import {compareTimes} from './log-times.mjs';
import {board,kindOf,missionById,missions,readyFor} from './mission-start.mjs';
import {playSession,randomFrom} from './session.mjs';

test('the planned routes give every answer of every fork at least once',()=>{
  for(const mission of missions.filter(row=>!row.contract&&!row.retired)){
    const {routes}=planRoutes(mission),given=new Set(routes.flatMap(route=>route.answers));
    for(const {label} of forkAnswers(mission))assert.ok(given.has(label),mission.id+": "+label);
  }
});
test('an answer behind a condition is planned with what it needs, and the plain start comes first',()=>{
  const {routes,unreachable}=planRoutes(missionById('ch5-tragedy')),route=routes.find(row=>row.targets.includes('cadet/hide'));
  assert.deepEqual(unreachable,[]);assert.equal(routes[0].given.length,0);assert.ok(route.given.some(row=>row.flag==='side.sera'));
  // A closed way is listed with its condition, not dropped.
  const closed={start:'a',nodes:{a:{choices:[{id:'x',label:'X',next:'success'}]},b:{choices:[{id:'y',label:'Y',next:'success'},{id:'z',label:'Z',next:'success'}]}}};
  assert.deepEqual(planRoutes(closed).unreachable.map(row=>row.condition),['no way leads to this scene','no way leads to this scene']);
});
test('a shopper goes where the chart speaks of the goods, then to the nearest port not yet seen',()=>{
  const rows=[{value:'near',jumps:1,text:'Repair crews'},{value:'far',jumps:3,text:'Ore transfer anchor for drill crews'},{value:'short',jumps:1,text:'Tense · shortage: ore'},{value:'here',jumps:0,text:'ore'}];
  assert.equal(nextShop(rows,'Bulk ore',new Set()).value,'far');assert.equal(nextShop(rows,'Bulk ore',new Set(['far'])).value,'near');
  assert.equal(nextShop(rows,'Machine spares',new Set(['near','far','short'])),null);assert.deepEqual(goodsWords('Anvil memory alloy'),['anvil','alloy']);
});
test('hands: a way past a ring keeps its distance, and only a light gun is gentle',()=>{
  const ship={x:640,y:360,label:'Avoid · Sentri · 1.5 km'},at={x:650,y:360,label:'Mission · Port · 4 km'};
  assert.ok(around(at,ship,700).x-ship.x>100);assert.ok(around(at,ship,1200).x>around(at,ship,700).x);assert.equal(around({...at,x:1200},ship,300).x,1200);
  assert.ok(lightGun('White Star fusion pulse'));for(const words of ['Sparrow ×8','White Star neutron beam','Quarry heavy particle gun',''])assert.ok(!lightGun(words),words);
  assert.ok(wantedAlive({label:'Objective: Disable · Green · Courier'}));assert.ok(!wantedAlive({label:'Objective: Destroy · Raider'}));
});
test('results carry the version that made them, and two versions are told apart',()=>{
  assert.match(harnessHash(),/^[0-9a-f]{6}$/);assert.equal(harnessHash(),harnessHash());
  // Whatever a flight imports of the tools is in the hash, or an old flight would be used again after an edit to it.
  const here=fileURLToPath(new URL('.',import.meta.url)),tools=resolve(here,'..'),hashed=new Set(hashedFiles().map(name=>resolve(here,name))),seen=new Set();
  const walk=file=>{if(seen.has(file)||!file.startsWith(tools))return;seen.add(file);assert.ok(hashed.has(file),relative(tools,file)+' is read by a flight and not in its hash');
    if(file.endsWith('.mjs'))for(const [,to] of readFileSync(file,'utf8').matchAll(/(?:from|import)\s*\(?\s*'(\.\.?\/[^']+\.(?:mjs|json))'/g))walk(resolve(dirname(file),to));};
  for(const start of ['mission-run.mjs','past-run.mjs','run-session.mjs'])walk(resolve(here,start));assert.ok(seen.size>30);
  assert.deepEqual(labelsOf([{label:'a'},{label:'a'},{}]),[{label:'a',runs:2},{label:'no label',runs:1}]);
});
test('times are compared over the steps both flew',()=>{
  const node=(title,seconds)=>({title,at:seconds}),runs=[{mission:'ch5-tragedy',status:'success',seconds:300,steps:[node('Food from Mokafa',0),node('Into Brown Sector',100)]}];
  const row=compareTimes(runs,[1,2].map(()=>({missionId:'ch5-tragedy',outcome:'success',nodes:[{nodeId:'food',seconds:50,outcome:'success'},{nodeId:'gone',seconds:900}]})))[0];
  assert.deepEqual(row.steps,['food']);assert.equal(row.ratio,2);
});
test('each answer of a fork is played from one start, with the same answers before it',()=>{
  for(const mission of missions.filter(row=>!row.contract&&!row.retired)){
    const {runs,forks}=planForks(mission);
    for(const fork of forks){assert.ok(!fork.closed,mission.id+' '+fork.node);
      const mine=fork.answers.map(answer=>runs.find(run=>run.name===answer.run));
      assert.equal(new Set(mine.map(run=>JSON.stringify(run.given))).size,1,mission.id+' '+fork.node);
      assert.equal(new Set(mine).size,mine.length,mission.id+' '+fork.node);for(const [i,answer] of fork.answers.entries())assert.ok(mine[i].answers.includes(answer.label));}
    assert.equal(new Set(runs.map(run=>run.name)).size,runs.length,mission.id);
  }
});
test('the measured line names what differs, and tells other words from no difference',()=>{
  const run=(id,credits,epilogue,scene)=>({seconds:100,status:'success',deaths:0,choices:[{node:'a',id,at:10,shown:id}],steps:[{at:5,objective:'choice',title:'Fork',status:'active'},{at:10.4,objective:'travel',system:'sol',title:'Out',status:'active',words:scene,met:['Target · Raider','Protect · Barge']}],result:{credits,epilogue}});
  const of=(...rest)=>aftermath(run(...rest),'a',rest[0]),base=of('x',100,'Done.','Go.');
  assert.deepEqual([base.scenes,base.fights,base.beside,base.reward],[['Out'],['Raider'],['Protect Barge'],['100 cr']]);
  assert.deepEqual(differs(base,of('y',100,'Done.','Go.')),['nothing']);assert.deepEqual(differs(base,of('y',100,'Done, then.','Go.')),['words only']);assert.deepEqual(differs(base,of('y',50,'Other.','Go.')),['reward']);
  assert.equal(aftermath(run('x',1,'',''),'b','x'),null);
});
test('a later mission is started with each earlier answer, and only its own run can show what the answer changed',()=>{
  const live=missions.filter(row=>!row.contract&&!row.retired),rows=payoffs(live),later=live.find(row=>row.id==='ch5-fall'),runs=planPayoffs(later,rows);
  assert.ok(runs.length>=2);for(const run of runs)assert.equal(new Set(run.given.map(row=>row.flag)).size,run.given.length);
  const row=rows.find(row=>row.later==='ch5-fall'&&row.claims&&row.reader.kind==='voices'),played=run=>({job:run,nodes:[row.reader.node],radio:[],steps:[{words:run.after.includes([row.mission,row.node,row.id].join('/'))?'x '+row.reader.text:''}]});
  assert.equal(payoffSeen(row,runs.map(played)),'shown');assert.equal(payoffSeen(row,[]),'not played');
});
test('every kind of contract is among the missions, once',()=>{
  const kinds=missions.filter(row=>row.contract).map(kindOf);
  assert.ok(kinds.length>=10);assert.equal(new Set(kinds).size,kinds.length);
});
// One process holds one client, so the run and its replay share a seat: a whole job, from the berth to the result screen, by the hands alone.
test('a player takes a job at the berth, flies it and reads its result, and the pilot is never placed',async()=>{
  const wanted=missionById('contract-delivery'),tape=[];
  const seat=await openSeat({seed:1,board:board(wanted),tape:(act,argument)=>tape.push([seat?.room.steps??0,act,argument])});
  const {definition}=readyFor(wanted,seat.truth),player=createMissionPlayer('newcomer',randomFrom(38),{title:definition.title});
  const enough={};let last=null,moved=0;
  await playSession({seat,player,checks:[],seconds:900,onLook({truth}){
    const own=truth.state.pilots.find(row=>row.id===truth.pilotId),at={...own,system:truth.state.systemId};
    if(last&&!own.docked&&!last.docked&&!own.jump&&!last.jump&&at.system===last.system&&Math.hypot(at.x-last.x,at.y-last.y,at.z-last.z)>600)moved++;
    last=at;if(player.done)throw enough;
  }}).catch(error=>{if(error!==enough)throw error;});
  assert.equal(moved,0);assert.equal(player.done,'result screen');assert.ok(player.choices.length>=1);
});

test('the ship the job names is known by its mark and by the checklist; a ship without a name is not',()=>{
  const screen=(mark,list)=>({marks:{mission:mark?{label:mark}:null},line:id=>id==='missionChecklist'?list:''});
  const leader={label:'Target · Shadow flight leader · 3.8 km'},crab={label:'Target · Shadow battlecrab · 1.2 km'};
  assert.ok(namedByJob(leader,screen('Target · Shadow flight leader · 3.8 km','')));assert.ok(namedByJob(leader,screen(null,'Disable or destroy the Shadow flight leader Wait 150 s')));
  assert.ok(!namedByJob(crab,screen('Target · Shadow flight leader · 3.8 km','Disable or destroy the Shadow flight leader')));
  assert.ok(!namedByJob({label:'Target · 2.8 km'},screen('Mission · Rear screen · 2.8 km','')));
});

test('a whole mission is flown with the mission skills, a logged fight without them',()=>{
  const heard=onlyFight=>{const player=createMissionPlayer('fighter',randomFrom(1),{title:'',underWay:true,onlyFight});return player.skills;};
  for(const skill of FOR_MISSIONS){assert.ok(heard(false).includes(skill),skill);assert.ok(!heard(true).includes(skill),skill);}
});

test('in a place he has to hold he looks at the ship whose name is on the screen, and follows the marker again once it is back',()=>{
  const far={label:'Neroon’s warship · 392 m · Behind',role:'named',edge:true},near={label:'Unknown ship · 180 m',role:'named'},raider={label:'Target · Raider · 90 m',role:'target'};
  const screen=(line,ships=[],mission=null)=>({marks:{mission},ships,line:id=>id==='scanReadout'?line:''}),holding='Holding position · 28 s left · 250 m to the edge';
  assert.equal(heldPlace(screen(holding,[raider,far,near])).look,near);assert.equal(heldPlace(screen(holding,[raider])).look,undefined,'no name on the screen: he only stops');
  assert.equal(heldPlace(screen(holding,[near],{label:'Mission · In front of the dark ship · 510 m'})),null,'a mark is there to fly to');
  assert.equal(heldPlace(screen('Move into the marked area · 40 m to go',[near])),null);assert.equal(heldPlace(screen('')),null);
});
