// Strangers and chance fights do not bury a story moment (story-quiet.mjs), on real missions through the mission orders.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {callDue} from './call-variety.mjs';
import {advanceRaiders,frontierRaiderSystems} from './raider-encounters.mjs';
import {advanceBountyHunters} from './bounty-hunters.mjs';
import {advanceFrontierEncounters,launchFrontierEncounter} from './frontier-encounters.mjs';
import {distressView} from './distress-rescue.mjs';
import {hailClash} from './clash-aid.mjs';
import {noteBattleEnd} from './battle-bulletins.mjs';
import {battleIntel} from './battle-intel.mjs';
import {tickAmbush,warnMilli} from './hyperspace-ambush.mjs';
import {simNow} from './sim-random.mjs';
import {bulletinsHeld,callsHeld,chanceQuiet,missionFight,quietReturnSeconds,choiceQuietSeconds,workLeft} from './story-quiet.mjs';

const definitions=missionDefinitions;
const find=id=>definitions.find(d=>d.id===id);

// The real Zagros escort: accept, fly to the lane, and the launch starts the fight.
function zagros({wing=false,mission=find('convoy-zagros')}={}){
  const list=definitions.map(d=>d.id===mission.id?mission:d);
  const region=createRegion();attachMissionRewardAdapter(region);
  const home=region.get(mission.contact.systemId),world=region.get('zagros');
  const seat=(id,legalId)=>{
    addPilot(home,id,id);
    const pilot=home.pilots.get(id);
    Object.assign(pilot,{legalId,docked:true,portId:mission.contact.portId,speed:0});
    return pilot;
  };
  const pilot=seat('p','seat'),mate=wing?seat('q','mate'):null;
  region.missionOnline=new Set(['seat','mate']);
  const state=initializeMissionSystem(region,list);
  state.year=2259;state.resolved=['convoy-clinic-stock'];
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:mission.id,offerRevision:state.worldRevision},list),state.notice);
  const run=state.runs.at(-1),step=(dt=.05)=>advanceMissionSystem(region,dt,list);
  if(mate&&!run.members.some(m=>m.id==='mate'))missionOrder(region,mate,{action:'join',runId:run.id,runRevision:run.revision},list);
  for(const p of [pilot,mate].filter(Boolean)){
    home.pilots.delete(p.id);world.pilots.set(p.id,p);
    Object.assign(p,{docked:false,portId:null});
    [p.x,p.y,p.z]=mission.nodes.reach.objective.position;
  }
  for(let i=0;i<60&&run.node!=='escort';i++)step();
  assert.equal(run.node,'escort');
  step();
  const ships=group=>findMissionEntities(region,run,group);
  const finish=()=>{
    const [lead]=ships('zagros-lead'),[hauler]=ships('zagros-haulers');
    const lane=mission.nodes.escort.objective.objectives.find(item=>item.type==='escort').destination;
    [pilot.x,pilot.y,pilot.z]=lane;[hauler.x,hauler.y,hauler.z]=lane;
    lead.disabled=true;step();step();
    assert.equal(run.node,'delivered');
  };
  return {region,state,run,pilot,mate,world,home,step,ships,finish};
}
function stranger(world,id='s'){
  addPilot(world,id,'Stranger');
  const pilot=world.pilots.get(id);
  Object.assign(pilot,{legalId:id,docked:false,portId:null,x:900,y:0,z:900,speed:40});
  return pilot;
}

test('calls wait while the mission hostiles are on the pilot or the wards, for that pilot only',()=>{
  const {world,pilot,finish}=zagros();
  const other=stranger(world);
  assert.ok(missionFight(world,pilot));
  assert.ok(callsHeld(world,pilot)&&!callDue(world,pilot));
  assert.ok(!callsHeld(world,other)&&callDue(world,other),'an uninvolved pilot in the same system still hears calls');
  finish();
});

test('a call already on the air is kept off the radio in a fight, and is not repeated once heard',()=>{
  const {region,world,pilot,run}=zagros();
  let now=1e9;region.clock=()=>now;
  const hostiles=world.traffic.filter(ship=>ship.missionRun===run.id&&ship.missionHostile);
  const fight=on=>{for(const ship of hostiles)ship.disabled=!on;};
  fight(false);
  Object.assign(pilot,{x:0,y:0,z:3000});
  const launch=()=>{world.frontierEncounter=null;
    const event=launchFrontierEncounter(world,pilot,'distress',()=>.3);
    assert.ok(event);return event;};
  // Never heard: held in the fight, and it comes afterwards.
  launch();
  fight(true);
  assert.equal(distressView(world,pilot),null);
  assert.ok(distressView(world,pilot,{direct:true}),'the pilot can still hail the freighter');
  fight(false);
  assert.equal(distressView(world,pilot).broadcast,true);
  // Heard before the fight: not said again, but still there to answer.
  now+=20000;
  fight(true);
  assert.equal(distressView(world,pilot),null);
  fight(false);
  assert.equal(distressView(world,pilot),null);
  assert.equal(distressView(world,pilot,{direct:true}).broadcast,false);
});

test('battle reports wait while the mission is at work in the system',()=>{
  const {region,world,home,pilot}=zagros();
  const other=stranger(world);
  region.missionOnline.add('s');
  const clash={row:'open',count:1,sides:['narn','centauri'],center:{x:4000,y:0,z:0},phase:'live'};
  world.clash=clash;
  hailClash(world,clash,[pilot,other],{narn:'Narn',centauri:'Centauri'});
  assert.equal(pilot.encounterHail,undefined);
  assert.ok(other.encounterHail,'the uninvolved pilot gets the report');
  assert.ok(!clash.heard.includes('seat'),'held, not spent');
  // The chart's report of a battle just over waits too.
  world.clash=null;
  noteBattleEnd(world,{row:'open',a:'narn',b:'centauri'},simNow(region));
  assert.equal(battleIntel(region,pilot,world,[],undefined,undefined)?.zagros,undefined);
  assert.ok(battleIntel(region,other,world,[],undefined,undefined)?.zagros);
  assert.ok(!bulletinsHeld(home,{...pilot,legalId:'nobody'}));
});

test('a fork answered in flight keeps strangers quiet for a minute',()=>{
  const mission=find('side-proxima'),region=createRegion();attachMissionRewardAdapter(region);
  const home=region.get(mission.contact.systemId);
  addPilot(home,'p','Pilot');
  const pilot=home.pilots.get('p');
  Object.assign(pilot,{legalId:'seat',docked:true,portId:mission.contact.portId,speed:0});
  region.missionOnline=new Set(['seat']);
  const state=initializeMissionSystem(region,definitions);
  state.year=2261;state.resolved=[...mission.requirements.resolved??[]];state.completed=[...mission.requirements.completed??[]];
  state.flags['canon.ancientsDeparted']=true;
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:mission.id,offerRevision:state.worldRevision},definitions),state.notice);
  const run=state.runs.at(-1);
  run.node='surrender';
  Object.assign(pilot,{docked:false,portId:null});
  const choice=mission.nodes.surrender.choices.find(entry=>!entry.when);
  missionOrder(region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:choice.id},definitions);
  const answered=region.missionGraph.runs.at(-1);
  assert.equal(answered.choiceAt,region.missionGraph.clock??0);
  assert.ok(callsHeld(home,pilot));
  region.missionGraph.clock=answered.choiceAt+choiceQuietSeconds+1;
  assert.ok(!callsHeld(home,pilot));
});

test('a step with a clear radio keeps strangers quiet for as long as it lasts',()=>{
  const {region,world,pilot,run,finish}=zagros();finish();
  assert.ok(!callsHeld(world,pilot));
  run.definitionSnapshot.nodes[run.node].radio='clear';
  assert.ok(callsHeld(world,pilot));
  region.missionGraph.clock=(region.missionGraph.clock??0)+choiceQuietSeconds*10;
  assert.ok(callsHeld(world,pilot),'no clock of its own');
  run.stage='success';
  assert.ok(!callsHeld(world,pilot),'over with the run');
});

test('the way home is quiet: no raiders or hunters on the pilot, others unaffected',()=>{
  const {region,world,pilot,run,finish,step}=zagros();
  const other=stranger(world);
  assert.ok(!chanceQuiet(world,pilot));
  finish();step();
  assert.ok(chanceQuiet(world,pilot));
  assert.ok(!chanceQuiet(world,other));
  assert.ok(frontierRaiderSystems.has('zagros'));
  for(const p of [pilot,other])Object.assign(p,{x:2500,y:0,z:2500,speed:60,raiderTravelSeconds:44});
  world.raiders=[];
  advanceRaiders(world,2,()=>false,()=>0);
  assert.deepEqual(world.raiders.map(ship=>ship.aggressor),[other.id]);
  // Warrant hunters: delayed, never cancelled.
  world.raiders=[];world.pilots.delete(other.id);
  pilot.account.localHeat={...pilot.account.localHeat,zagros:8};
  Object.assign(pilot,{x:9000,y:0,z:9000});
  for(let i=0;i<60;i++)advanceBountyHunters(world,1,()=>false,()=>0);
  assert.equal(world.raiders.length,0);
  region.missionGraph.runs.at(-1).homeward={};
  for(let i=0;i<60;i++)advanceBountyHunters(world,1,()=>false,()=>0);
  assert.ok(world.raiders.some(ship=>ship.bountyContract&&ship.aggressor===pilot.id));
});

test('no frontier raid comes for a pilot on the way home',()=>{
  const {world,pilot,finish,step}=zagros();
  finish();step();
  Object.assign(pilot,{x:15000,y:0,z:0});
  world.raiders=[];world.clash=null;world.traffic=[];
  for(let i=0;i<400;i++)advanceFrontierEncounters(world,1,()=>false,()=>0);
  assert.ok(!world.raiders.some(ship=>ship.frontierRole==='raider'&&ship.aggressor===pilot.id));
});

test('a hyperspace leg is not ambushed while every pilot on it is on the way home',()=>{
  const {region,world,pilot,finish,step}=zagros();
  finish();step();
  const instance={id:'lane',seed:1,members:['p'],homes:{p:'zagros'},nodes:[0],route:['zagros','epsilon'],legs:[{lengthMilli:200000,from:'zagros',to:'epsilon'}],totalMilli:200000};
  pilot.hyper={instance:'lane',node:0,s:199000,state:'lane',rating:1,u:0,v:0};
  region.hyper={instances:{lane:instance}};
  assert.ok(pilot.hyper.s>=warnMilli(instance,0,1));
  tickAmbush(region,instance,{},.05);
  assert.deepEqual(instance.ambush.legs[0],{state:'done',hit:false,atMilli:instance.ambush.legs[0].atMilli});
  assert.equal(instance.ambush.legs[0].kind,undefined);
});

test('the quiet ends on landing, at the time limit, and when the pilot attacks somebody',()=>{
  {
    const {world,pilot,finish,step}=zagros();
    finish();step();
    pilot.docked=true;step();
    pilot.docked=false;step();
    assert.ok(!chanceQuiet(world,pilot),'landed');
  }
  {
    const {world,pilot,finish,step}=zagros();
    finish();step();
    step(quietReturnSeconds-2);
    assert.ok(chanceQuiet(world,pilot));
    step(3);
    assert.ok(!chanceQuiet(world,pilot),'time limit');
  }
  {
    const {world,pilot,finish,step}=zagros();
    finish();step();
    const hit=ship=>{world.impacts=[{tick:world.tick,ownerId:pilot.id,targetId:ship.id}];};
    const attacker={id:'foe',kind:'raider',aggressor:pilot.id,x:0,y:0,z:0};
    const trader={id:'trader',kind:'freighter',x:0,y:0,z:0};
    (world.raiders??=[]).push(attacker);world.traffic.push(trader);
    step();hit(attacker);step();
    assert.ok(chanceQuiet(world,pilot),'shooting back is allowed');
    hit(trader);step();
    assert.ok(!chanceQuiet(world,pilot),'attacking somebody ends it');
  }
});

test('leaving and rejoining keeps the time left; a second pilot is counted separately',()=>{
  const {world,pilot,mate,run,region,finish,step}=zagros({wing:true});
  assert.ok(run.members.some(m=>m.id==='mate'),'the wingmate is on the run');
  world.pilots.delete(mate.id);region.missionOnline.delete('mate');
  finish();step();
  assert.ok(chanceQuiet(world,pilot));
  step(100);
  region.missionOnline.add('mate');world.pilots.set(mate.id,mate);step();
  assert.ok(chanceQuiet(world,mate),'a pilot who was away is still covered');
  const left=region.missionGraph.runs.at(-1).homeward;
  assert.ok(left.mate>left.seat+90);
  pilot.docked=true;step();
  assert.ok(!chanceQuiet(world,pilot)&&chanceQuiet(world,mate));
  mate.docked=true;step();
  assert.deepEqual(region.missionGraph.runs.at(-1).homeward,{});
});

test('a mission without the field gets no quiet way home, and the field is validated',()=>{
  const {quietReturn,...plain}=find('convoy-zagros');assert.equal(quietReturn,true);
  const {world,pilot,finish,step}=zagros({mission:plain});
  finish();step();
  assert.ok(!chanceQuiet(world,pilot));
  assert.doesNotThrow(()=>validateMissionDefinitions(definitions));
  assert.throws(()=>validateMissionDefinitions(definitions.map(d=>d.id==='convoy-zagros'?{...d,quietReturn:false}:d)),/quietReturn/);
});

test('the three missions reach their way home where the last fight ends',()=>{
  const rows=[['ch4-apotheosis',['warn','eclipse','shot','run'],['tally','home','count','report']],
    ['ch4-into-the-fire',['screen'],['quiet']],['convoy-zagros',['reach','escort'],['delivered']]];
  for(const [id,before,after] of rows){
    for(const node of before)assert.equal(workLeft(find(id),node),true,id+' '+node);
    for(const node of after)assert.equal(workLeft(find(id),node),false,id+' '+node);
  }
});
