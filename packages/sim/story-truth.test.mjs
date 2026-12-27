// What a mission says must match what happened. Real missions of chapters 1 to 3 and the Ranger arc, started at the step in question:
// a refused favour stays refused, an escort that arrived says so and is safe, a lost defense grid is called, and nobody sends the pilot
// to report to a man who is missing.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {addPilot} from './flight.mjs';
import {advanceMissionSystem,missionOrder,missionSystemView} from './mission-system.mjs';
import {missionNavigationObjective} from './mission-navigation.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {testMissionPredicate} from './mission-predicates.mjs';
import {immuneTo} from './named-killer.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {landWard,newRegion,place,prepare} from './mission-autoplay-support.mjs';

// The real mission, opened at `node`, with one pilot docked at its giver.
function open(id,{node,flags={},compact,resolved=[],change}={}){
  const real=missionDefinitions.find(def=>def.id===id),def={...structuredClone(real),requirements:{},...(node&&{start:node})};change?.(def);
  const region=newRegion(),{systemId,portId}=def.contact;seedSimRandom(region,4242);
  addPilot(region.get(systemId),'ace','Ace');const pilot=region.get(systemId).pilots.get('ace');pilot.legalId='seat:ace';
  prepare(region,real,pilot);const state=region.missionGraph;Object.assign(state.flags,flags);state.resolved.push(...resolved);
  if(compact)pilot.account.patrons={...(pilot.account.patrons??{}),compact};
  place(region,pilot,systemId,{portId});
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:id,offerRevision:state.worldRevision},[def]),state.notice);
  const c={region,state,pilot,def,run:state.runs.at(-1)};
  c.tick=(dt=.05)=>advanceMissionSystem(region,dt,[def]);
  c.choose=choiceId=>assert.ok(missionOrder(region,pilot,{action:'choose',runId:c.run.id,runRevision:c.run.revision,choiceId},[def]),state.notice);
  c.go=(system,where)=>{place(region,pilot,system,where);c.tick();};
  c.view=()=>missionSystemView(region,pilot,[def]).active;
  c.ships=group=>findMissionEntities(region,c.run,group);
  c.said=()=>(c.run.hailEvents??[]).map(hail=>hail.speaker+': '+hail.text);
  c.tick();return c;
}
const beside=(pilot,ship,metres)=>Object.assign(pilot,{docked:false,portId:null,x:ship.x+metres,y:ship.y+60,z:ship.z,vx:0,vy:0,vz:0,speed:0});
const down=ship=>Object.assign(ship,{hull:0,destroyed:true});

test('3.3 a captain who says no to Morden flies to Gorash without his case, and only Garibaldi pays him',()=>{
  const paid={};
  for(const answer of ['listen','refuse']){
    const c=open('ch3-shadow-dancing',{compact:'shadow'});
    assert.equal(c.run.node,'shadowBrief');c.choose('agree');c.choose(answer);
    if(answer==='refuse'){assert.equal(c.run.node,'mordenRefusal');c.choose('continue');}
    c.tick();
    if(answer==='refuse')assert.equal(c.state.flags['ch3.mordenCase'],'refused');
    if(answer==='listen'){assert.equal(c.run.node,'mordenTake');c.choose('take');}
    else assert.equal(c.run.node,'gorashDock');
    assert.equal(!!c.run.cargo['morden-package'],answer==='listen','only the captain who took the favour carries the case');
    c.go('gorash',{portId:'gorash-port'});
    assert.equal(c.run.node,answer==='listen'?'sorelScene':'otherCourier');
    c.choose('launch');assert.equal(c.run.node,'choose','both roads reach the same decision');
    // The flight is staged. What is checked is who is paid at the end of it.
    c.run.node='sorelEscaped';c.go('epsilon',{position:[0,0,4000]});c.go('epsilon',{portId:'station'});
    assert.equal(c.run.node,'sorelDebrief');c.choose('send');assert.equal(c.run.stage,'success');
    paid[answer]=c.run.rewardV2.frozen.claims[c.pilot.legalId].credits;
  }
  const {credits}=missionDefinitions.find(def=>def.id==='ch3-shadow-dancing').rewards;
  assert.equal(paid.listen,credits+400);assert.equal(paid.refuse,credits+50);
});

test('2.2 a transport that arrives without its escort says so, never asks for a jump, and is not reported lost',()=>{
  const c=open('ch2-coming-of-shadows',{node:'escort',flags:{'ch2.berths':'list'}}),world=c.region.get('narn');
  const driver=createFlightDriver(c.region,[c.def],[c.pilot]);place(c.region,c.pilot,'narn',{position:[0,0,0]});
  const ship=()=>c.ships('relief')[0];let joined=false;
  while(driver.seconds<400&&!ship()?.missionArrived){
    beside(c.pilot,ship(),joined?9000:400);joined||=!!ship().missionJoined;
    for(const hostile of world.traffic)if(hostile.missionRun===c.run.id&&hostile.missionHostile)hostile.disabled=true;
    driver.step([[c.pilot,{}]]);
  }
  assert.ok(ship().missionArrived,'Ka’Dar reached the lane');
  for(let i=0;i<30*25;i++){beside(c.pilot,ship(),9000);driver.step([[c.pilot,{}]]);}
  assert.equal(c.run.node,'escort','the escort still has to come and see it through');
  const words=c.said().filter(line=>line.startsWith(ship().name));
  assert.ok(words.some(line=>/arrived/.test(line)&&/long way off/.test(line)),words.join(' | '));
  assert.ok(!words.some(line=>/[Jj]ump when/.test(line)),words.join(' | '));
  c.run.elapsed=c.run.clockStart+c.def.nodes.escort.timeout;c.tick();// the limit counts from lift-off
  assert.equal(c.run.node,'wentAhead');c.choose('hear');
  assert.equal(c.run.stage,'failure');assert.equal(c.state.flags['ch2.reliefSurvived'],true);
});

test('2.2 a transport that never arrived is still a loss',()=>{
  const c=open('ch2-coming-of-shadows',{node:'escort',flags:{'ch2.berths':'list'}});
  c.go('narn',{position:[0,9000,0]});c.tick();c.run.elapsed=c.run.clockStart+c.def.nodes.escort.timeout;c.tick();
  assert.equal(c.run.node,'transportLost');
});

test('2.2 the way home announces Ka’Dar at Babylon 5 once',()=>{
  const c=open('ch2-coming-of-shadows',{node:'platform'});c.go('narn',{position:[0,9000,0]});c.run.node='reception';
  assert.doesNotMatch(c.def.nodes.reception.text,/has reached Babylon 5/);
  c.go('epsilon',{position:[0,0,4000]});c.tick();
  assert.equal(c.said().filter(line=>/Ka’Dar is close behind you/.test(line)).length,1);
});

test('a pod says it has arrived only when it is safe: under attack it says so and can still be lost',()=>{
  // With a second thing to do the step outlasts the arrival: a leader far off, who has to go down as well.
  const change=def=>{const {rescue,salvage}=def.nodes,leader={...salvage.enter.find(item=>item.group==='wreck-guard'),group:'leader',position:[0,30000,0]};
    rescue.enter.push(leader);rescue.objective={type:'all',objectives:[rescue.objective,{type:'down',group:'leader'}]};};
  const c=open('ch3-shadow-dancing',{node:'rescue',change}),driver=createFlightDriver(c.region,[c.def],[c.pilot]);
  const {destination}=c.def.nodes.rescue.objective.objectives[0];
  place(c.region,c.pilot,'silent_spire',{position:destination});
  driver.step([[c.pilot,{}]]);
  const [first]=c.ships('pods');landWard(first,destination);
  const fly=seconds=>{for(let i=0;i<seconds*30;i++){beside(c.pilot,first,300);driver.step([[c.pilot,{}]]);}},words=()=>c.said().filter(line=>/lifeboat/i.test(line.split(':')[0]));
  // The hunters come ten seconds into the step.
  c.run.elapsed=10;fly(2);assert.ok(c.ships('boat-hunters').some(ship=>ship.hull>0),'the fighters are there');
  assert.equal(immuneTo(first,'hunter'),false,'the pilot still has to win this');
  assert.ok(!words().some(line=>/safe here|Thank you for the cover/.test(line)),words().join(' | '));
  const beaten=()=>{for(const group of ['boat-hunters','boat-hunters-2'])for(const ship of c.ships(group))ship.disabled=true;};
  for(let i=0;i<30;i++){beaten();fly(1);}
  assert.equal(c.run.node,'rescue','the leader still holds the approach');
  assert.equal(immuneTo(first,'hunter'),true);
  assert.ok(words().some(line=>/safe here|Thank you for the cover/.test(line)),words().join(' | '));
  first.missionArrived=false;Object.assign(first,{x:first.x-3000});driver.step([[c.pilot,{}]]);
  assert.equal(immuneTo(first,'hunter'),false);
});

test('3.3 a lost rescue is reported at the watch platform, not to Sheridan',()=>{
  for(const [node,group,lost] of [['rescue','pods','podsLost'],['breakout','third-mercy','mercyLost']]){
    const c=open('ch3-shadow-dancing',{node});c.go('silent_spire',{position:[0,9000,0]});
    c.ships(group).forEach(down);c.tick();assert.equal(c.run.node,lost);
    const goal=missionNavigationObjective(c.view());
    assert.equal(goal.systemId,'silent_spire');assert.equal(goal.siteId,'silent_spire-port');
    assert.match(goal.step,/watch keeper/);assert.doesNotMatch(goal.step,/Sheridan/);
  }
});

test('3.1 somebody says so when the defense grid is gone, once',()=>{
  for(const [hit,speaker] of [[false,/^Commander Susan Ivanova/],[true,/^Lieutenant Corwin/]]){
    const c=open('ch3-severed-dreams',{node:'secede'});c.go('epsilon',{position:[0,3000,4000]});
    assert.ok(!testMissionPredicate({gridDown:true},c.state,c.run));
    assert.ok(!c.said().some(line=>/grid/.test(line)&&/lost|down/.test(line)));
    const ivanovaHit=()=>{(c.run.eventTimes??={})['secede:ivanova-hit']=c.run.elapsed;};if(hit)ivanovaHit();
    const {groups,grid}=c.def.nodes.secede.objective;
    ((c.run.defenseDamage??={})[groups[0]]??={}).gridLoss=grid.capacity;c.tick();c.tick();
    assert.ok(testMissionPredicate({gridDown:true},c.state,c.run));
    const calls=c.said().filter(line=>/lost the defense grid|defense grid is down/.test(line));
    assert.equal(calls.length,1);assert.match(calls[0],speaker);
    ivanovaHit();c.tick();
    assert.equal(c.said().filter(line=>/lost the defense grid|defense grid is down/.test(line)).length,1,'the second voice does not repeat it');
  }
});

test('3.1 the record copied in 1.3 is asked for and paid for, and only then',()=>{
  const paid={};
  for(const kept of ['copy','whole']){
    const c=open('ch3-severed-dreams',{node:'after',flags:{'ch1.ruskRecord':kept}});
    c.go('epsilon',{position:[0,0,4000]});c.go('epsilon',{portId:'station'});
    assert.equal(c.run.node,kept==='copy'?'copyAsked':'deported');
    if(kept==='copy')c.choose('give');
    c.choose('home');assert.equal(c.run.stage,'success');
    paid[kept]=c.run.rewardV2.frozen.claims[c.pilot.legalId].credits;
  }
  assert.equal(paid.copy-paid.whole,150);
});

const heard=c=>c.view().voices.map(voice=>voice.speaker+': '+voice.text).join('\n');
test('3.2 Nella Orr introduces herself to a captain who has not met her',()=>{
  assert.match(heard(open('ch3-ship-of-tears',{node:'manifest'})),/you don’t know me. I’m Nella Orr/);
  const met=heard(open('ch3-ship-of-tears',{node:'manifest',resolved:['side-missing']}));
  assert.match(met,/Nella Orr/);assert.doesNotMatch(met,/you don’t know me/);
});

test('the White Star scene does not praise a captain who sold the trainees out',()=>{
  const sold=open('ranger-long-watch',{node:'jump',flags:{'rangers.quietCargo':'sold','rangers.longWatch':'held'}});
  assert.match(heard(sold),/You were paid once/);assert.doesNotMatch(sold.def.nodes.jump.text,/twice/);
  assert.doesNotMatch(heard(open('ranger-long-watch',{node:'jump',flags:{'rangers.quietCargo':'held','rangers.longWatch':'held'}})),/You were paid once/);
});

test('no question offers two answers that are the same answer',()=>{
  const same=[];
  for(const def of missionDefinitions.filter(def=>!def.retired))for(const [id,node] of Object.entries(def.nodes)){
    const rows=(node.choices??[]).map(({id:_,label,...rest})=>JSON.stringify(rest));
    if(new Set(rows).size<rows.length)same.push(def.id+'/'+id);
  }
  assert.deepEqual(same,[]);
});

test('Holding the Pier: the cutter comes in, and then she turns and leaves before the minute is up',()=>{
  const c=open('side-pier',{node:'standoff',flags:{'ch3.cutter':'destroyed'}}),{position,seconds}=c.def.nodes.standoff.objective;
  c.go('new_harbor',{position});const driver=createFlightDriver(c.region,[c.def],[c.pilot]),gap=[],ship=()=>c.ships('plain-count')[0];
  const from=()=>Math.hypot(ship().x-position[0],ship().y-position[1],ship().z-position[2]);
  for(let i=0;i<seconds*30+30&&c.run.node==='standoff';i++){
    Object.assign(c.pilot,{x:position[0],y:position[1],z:position[2],vx:0,vy:0,vz:0,speed:0});driver.step([[c.pilot,{}]]);
    if(ship()&&!ship().destroyed)gap[Math.floor(c.run.holdSeconds??0)]=from();
  }
  assert.equal(c.run.node,'vote');
  assert.ok(gap[54]<gap[45]-50,'she moves in: '+gap[45]+' to '+gap[54]);
  assert.ok(gap[59]>gap[56],'she moves away: '+gap[56]+' to '+gap[59]);
  const said=c.said().join('\n');
  assert.match(said,/We are leaving/);assert.match(said,/one of our cutters at Babylon 5/);assert.doesNotMatch(said,/not on our sheet/);
});

test('3.3 every ending says that both Sheridan and Garibaldi are missing',()=>{
  const nodes=missionDefinitions.find(row=>row.id==='ch3-shadow-dancing').nodes,endings=Object.values(nodes).flatMap(node=>node.choices??[]).filter(choice=>choice.epilogue);
  assert.ok(endings.length>=10);
  for(const {id,epilogue} of endings){assert.match(epilogue,/Sheridan/,id);assert.match(epilogue,/Garibaldi/,id);}
});

test('3.3 Morden asks a captain who refused the case something else when it is lost',()=>{
  for(const refused of [false,true]){
    const c=open('ch3-shadow-dancing',{node:'sorelLostDebrief',compact:'shadow'});if(refused)c.run.history.unshift({node:'mordenRefusal'});
    const lines=c.view().voices.map(voice=>voice.text).join('\n');
    assert.equal(/small favour/.test(lines),!refused);assert.equal(/You said no to the case/.test(lines),refused);
  }
});
