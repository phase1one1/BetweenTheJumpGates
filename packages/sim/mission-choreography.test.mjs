import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {eventClock,extraTriggerMet,noteEventFired} from './event-triggers.mjs';
import {missionBeatsFor,recordMissionBeat} from './mission-beats.mjs';
import {createRegion} from './regional.mjs';
import {initializeMissionSystem} from './mission-system.mjs';
import {addPilot} from './flight.mjs';
import {applyMissionEffect,findMissionEntities,moveMissionEntities} from './mission-scenarios.mjs';

const mission=missionDefinitions.find(m=>m.id==='ch3-severed-dreams');
test('station defense requires a local port, a local cutoff and bounded capacity and pay',()=>{
  for(const bad of [{portId:'missing'},{capacity:0},{capacity:Infinity},{until:'missing'},{bonusCredits:-1},{bonusCredits:1.5}]){
    const all=structuredClone(missionDefinitions);
    Object.assign(all.find(m=>m.id===mission.id).nodes.secede.objective.grid,bad);
    assert.throws(()=>validateMissionDefinitions(all),/defense grid/);
  }
});
test('a local defense wing needs a friendly assignment and a port in its own system',()=>{
  const all=structuredClone(missionDefinitions);
  const wing=all.find(m=>m.id===mission.id).nodes.secede.enter.find(e=>e.group==='b5-wing');
  assert.equal(wing.returnPortId,'station');
  validateMissionDefinitions(all);
  wing.returnPortId='missing-berth';
  assert.throws(()=>validateMissionDefinitions(all),/returnPortId/);
  wing.returnPortId='station';
  wing.hostile=true;
  assert.throws(()=>validateMissionDefinitions(all),/returnPortId/);
});

test('automatic groups validate against their own transit capability and combat orders',()=>{
  const all=structuredClone(missionDefinitions),node=all.find(m=>m.id===mission.id).nodes.secede;
  const fighters=node.enter.find(e=>e.group==='ef-furies'),capital=node.enter.find(e=>e.group==='ef-destroyer');
  delete fighters.carrierGroup;
  Object.assign(fighters,{arrival:'auto',attackPattern:'intercept'});
  validateMissionDefinitions(all);
  fighters.ships[0].disabled=true;
  assert.throws(()=>validateMissionDefinitions(all),/disabled/);
  delete fighters.ships[0].disabled;
  fighters.follow=true;
  assert.throws(()=>validateMissionDefinitions(all),/intercept/);
  delete fighters.follow;
  capital.arrival='auto';
  node.events.at(-1).effects.push({type:'jumpOut',group:capital.group});
  assert.throws(()=>validateMissionDefinitions(all),/release with depart/);
});

test('a real gate wave cannot signal readiness from its first crossing',()=>{
  const {region,run}=scene(),group='b5-wing';
  const spawn=mission.nodes.secede.enter.find(e=>e.group===group);
  applyMissionEffect(region,{},run,{...spawn,arrival:'auto',hold:true},'wave');
  const ships=findMissionEntities(region,run,group);
  const ready=()=>extraTriggerMet(region,run,{kind:'formationReady',group});
  assert.ok(!ready());
  let partial=false;
  for(let i=0;i<600&&!ready();i++){
    moveMissionEntities(region,run,.1);
    if(ships.some(s=>s.inTransit)&&ships.some(s=>!s.inTransit)){
      partial=true;
      assert.ok(!ready());
    }
  }
  assert.ok(partial&&ready());
});
function scene(){
  const region=createRegion(),world=region.get('epsilon');
  initializeMissionSystem(region,missionDefinitions);
  addPilot(world,'p','Pilot');
  const pilot=world.pilots.get('p');
  Object.assign(pilot,{docked:false,legalId:'seat'});
  region.missionOnline=new Set(['seat']);
  const run={id:'trial',node:'secede',stage:'active',members:[{id:'seat'}],groups:{},receipts:[],elapsed:2,definitionSnapshot:structuredClone(mission)};
  region.missionGraph.runs.push(run);
  return {region,run,pilot};
}
test('pressure requires a single bounded threshold and distinct local groups',()=>{
  const all=structuredClone(missionDefinitions),node=all.find(m=>m.id===mission.id).nodes.secede;
  const trigger={kind:'pressure',group:'b5-wing',attackers:['ef-destroyer','ef-furies'],distance:3000};
  const event={id:'counterattack',after:1,following:'grid-opens',trigger:{...trigger,atMost:0},effects:[]};
  // Make room for the extra test order within the per-node event budget.
  node.events=[...node.events.filter(row=>row.id!=='wings-hold'),event];
  validateMissionDefinitions(all);
  event.trigger={...trigger,atLeast:1};
  validateMissionDefinitions(all);
  for(const bad of [{},{atLeast:0},{atMost:-1},{atLeast:1,atMost:2},{atMost:1.2},{atLeast:257},
      ...[{distance:0},{distance:Infinity},{attackers:[]},{attackers:['missing']},{attackers:['b5-wing']},
        {attackers:['ef-furies','ef-furies']}].map(fields=>({atMost:1,...fields}))]){
    event.trigger={...trigger,...bad};
    assert.throws(()=>validateMissionDefinitions(all),/pressure/);
  }
});
test('pressure counts distinct live attackers targeting an in-range ward, including the range boundary',()=>{
  const {region,run}=scene(),spawn=mission.nodes.secede.enter.find(e=>e.group==='b5-wing');
  const deploy=group=>{
    applyMissionEffect(region,{},run,{...spawn,group},group);
    return findMissionEntities(region,run,group);
  };
  const pressure=threshold=>extraTriggerMet(region,run,{kind:'pressure',group:'b5-wing',attackers:['left','right'],distance:3000,...threshold});
  assert.ok(!pressure({atMost:0}));
  const [ward,other,third]=deploy('b5-wing'),[near,far,idle]=deploy('left');
  assert.ok(!pressure({atMost:0}));
  const [second]=deploy('right');
  for(const ship of [near,far,second])Object.assign(ship,{x:ward.x+3000,y:ward.y,z:ward.z,npcTarget:ward.id});
  far.x+=1;
  idle.npcTarget=near.id;
  assert.ok(pressure({atLeast:2})&&!pressure({atMost:1}));
  assert.ok(pressure({atMost:2})&&!pressure({atLeast:3}));
  second.disabled=true;
  for(const field of ['crippled','missionHoldFire','missionHold','missionEscortStaging','inTransit','missionGateIncoming','missionDeparted']){
    near[field]=true;
    assert.ok(pressure({atMost:0}),field);
    delete near[field];
  }
  ward.destroyed=true;
  assert.ok(pressure({atMost:0}));
  other.destroyed=third.destroyed=true;
  assert.ok(!pressure({atMost:0}));
  ward.destroyed=false;
  run.groups.right.systemId='sol';
  assert.ok(!pressure({atLeast:1}));
  run.groups.right.systemId='epsilon';
  run.waves=[{group:'right',node:run.node}];
  assert.ok(!pressure({atLeast:1}));
  run.waves=[];
  const world=region.get('epsilon');
  world.traffic=world.traffic.filter(ship=>ship!==near);
  assert.ok(!pressure({atMost:0}));
  run.groups.left.outcomes={[near.id]:{destroyed:true}};
  assert.ok(pressure({atMost:0}));
});
test('a whole formation must finish transit and reach its posts, and missing ships are not proof of clearance',()=>{
  const {region,run}=scene(),group='b5-wing';
  const spawn=mission.nodes.secede.enter.find(e=>e.group===group);
  applyMissionEffect(region,{},run,spawn,'wing');
  const [first,second,third]=findMissionEntities(region,run,group);
  const ready=()=>extraTriggerMet(region,run,{kind:'formationReady',group});
  const clear=()=>extraTriggerMet(region,run,{kind:'fleetClear',group});
  assert.ok(ready());assert.ok(!clear());
  run.waves=[{group,node:run.node}];assert.ok(!ready());delete run.waves;
  first.missionGateIncoming={phase:'waiting'};assert.ok(!ready());delete first.missionGateIncoming;
  second.missionVortex={kind:'arrive'};assert.ok(!ready());delete second.missionVortex;
  second.missionPost=[1,2,3];assert.ok(!ready());delete second.missionPost;
  first.destroyed=true;assert.ok(ready());
  second.missionDeparted=true;third.disabled=true;
  assert.ok(!clear());assert.ok(!ready());
  const world=region.get('epsilon');
  world.traffic=world.traffic.filter(s=>s!==third);
  assert.ok(!clear());
  run.groups[group].outcomes={[third.id]:{departed:true}};
  assert.ok(clear());assert.ok(!ready());
  run.waves=[{group,node:run.node}];assert.ok(!clear());
});

test('the next line follows the authored end of a shot on the wing clock and advertises continuity',()=>{
  const {region,run,pilot}=scene();
  const events=run.definitionSnapshot.nodes.secede.events;
  const first=events.find(e=>e.id==='delenn'),next=events.find(e=>e.following===first.id&&e.afterBeat);
  assert.ok(next?.beat?.line);
  assert.equal(eventClock(run,next),undefined);
  noteEventFired(run,first);
  recordMissionBeat(run,first.id,first.beat,'epsilon',[pilot],region,100);
  assert.equal(missionBeatsFor(region,pilot,101)[0].continues,true);
  run.elapsed+=first.beat.seconds-.25;
  assert.ok(eventClock(run,next)<0);
  run.elapsed+=.25;
  assert.equal(eventClock(run,next),0);
  next.after=1;
  assert.equal(missionBeatsFor(region,pilot,101)[0].continues,undefined);
});

// [mission, step, event, does another shot follow at once]
const SCENES=[
  ['ch3-severed-dreams','secede','destroyer',true],['ch3-severed-dreams','secede','illegal-orders',true],['ch3-severed-dreams','secede','refusal',false],
  ['ch3-severed-dreams','secede','churchill-ordered',true],['ch3-severed-dreams','secede','churchill-stays',true],['ch3-severed-dreams','secede','churchill-runs',false],
  ['ch3-severed-dreams','secede','relief-read',true],['ch3-severed-dreams','secede','somewhere-else',false],['ch3-severed-dreams','secede','last-gone',true],['ch3-severed-dreams','secede','minbari-withdraw',false],
  ['ch4-into-the-fire','challenge','killer-charge',true],['ch4-into-the-fire','challenge','killer-strike',false],['ch4-into-the-fire','challenge','death-cloud',true],['ch4-into-the-fire','challenge','minbari-volunteer',true],
  ['ch4-into-the-fire','challenge','second-missile',false],['ch4-into-the-fire','challenge','sheridan-pivot',true],['ch4-into-the-fire','challenge','lorien',true],['ch4-into-the-fire','challenge','shadows-seen',true],['ch4-into-the-fire','challenge','vorlons-seen',false],
  ['ch4-endgame','closing','apollo-arrives',true],['ch4-endgame','closing','apollo-shot',false],
  ['ch1-mind-war','depart','stranger',true],['ch1-mind-war','depart','raider-dark',false],
  ['ch2-twilight','sanctuaryBattle','warship',true],['ch2-twilight','sanctuaryBattle','sheridan',false]
];
test('shots that follow each other at once are one scene, and the last of them gives the view back',()=>{
  for(const [id,node,eventId,joined] of SCENES){
    const region=createRegion(),definition=structuredClone(missionDefinitions.find(m=>m.id===id)),event=definition.nodes[node].events.find(e=>e.id===eventId);
    const systemId=definition.nodes[node].objective.systemId??'epsilon',pilot=addPilot(region.get(systemId),'p','Pilot')??region.get(systemId).pilots.get('p');
    pilot.docked=false;pilot.legalId='p';
    const run={id:'r',stage:'active',node,definitionSnapshot:definition,members:[{id:'p'}],groups:{},receipts:[],eventTimes:{},elapsed:0};
    region.missionGraph={runs:[run],flags:{}};
    recordMissionBeat(run,eventId,{...event.beat,position:[0,0,0],radius:100},systemId,[pilot],region,100);
    const [row]=missionBeatsFor(region,pilot,101);
    assert.equal(row?.continues,joined||undefined,id+' '+eventId);
  }
});

test('real catalog accepts event chaining but rejects circular dependencies and missing shot durations',()=>{
  const all=structuredClone(missionDefinitions),node=all.find(m=>m.id===mission.id).nodes.secede;
  const first=node.events.find(e=>e.id==='delenn'),next=node.events.find(e=>e.following===first.id&&e.afterBeat);
  validateMissionDefinitions(all);
  first.following=next.id;
  assert.throws(()=>validateMissionDefinitions(all),/following/);
  delete first.following;
  next.following='grid-opens';
  assert.throws(()=>validateMissionDefinitions(all),/afterBeat/);
});
