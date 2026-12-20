// Mission side (owner 2026-11-28, bug: the Narn fleet killed the pilot during "The Coming of Shadows", a Narn relief escort).
// A story mission has a side faction; while the run is active that navy forgives stray hits, shows friendly on the chart, and
// engages the run's hostile ships. Plus the grudge meter: one stray hit never marks a navy anywhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion,tickRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {activeBelligerents} from './faction-war.mjs';
import {applyMissionEffect,findMissionEntities,moveMissionEntities} from './mission-scenarios.mjs';
import {reactToAttack} from './flight-traffic.mjs';
import {GRUDGE_DECAY_SECONDS,GRUDGE_THRESHOLD,hostilityReason,deliberateAttack,missionSide,systemStance,tickPilotSides} from './npc-engagement.mjs';

const definition=missionDefinitions.find(mission=>mission.id==='ch2-coming-of-shadows');

function escortScene(snapshot=definition){
  const region=createRegion(),world=region.get('narn');world.belligerents=activeBelligerents(2259,{},false);
  world.traffic=[];world.ambientTraffic=[];world.targets=[];
  addPilot(world,'p','Escort');const pilot=world.pilots.get('p');Object.assign(pilot,{x:0,y:60,z:850,docked:false});
  Object.assign(pilot.account,{attackedFactions:{narn:180},contractSide:{faction:'drazi',seconds:6},missionStanding:{}});
  const run={id:'side',stage:'active',title:'Side',members:[{id:'p'}],groups:{},receipts:[],definitionSnapshot:snapshot,node:'escort'};
  for(const effect of definition.nodes.escort.enter)if(!effect.when)applyMissionEffect(region,{},run,effect,effect.group);
  // Two Narn patrol ships on station near the raiders' approach.
  const patrol=(id,across)=>{
  const [rx,ry,rz]=definition.nodes.escort.enter.find(effect=>effect.group==='raiders').position,[x,y,z]=[rx+across,ry,rz+300];// beside the raiders, wherever the mission puts them
    const craft={id,name:'Narn '+id,kind:'patrol',faction:'narn',fleetFaction:'narn',hullId:'frazi',maxHull:400,hull:400,maxShield:100,shield:100,maxArmor:50,armor:50,
      x,y,z,aggressor:null,npcTarget:null,alertSeconds:0,responseDelay:0};
    world.ambientTraffic.push(craft);return craft;
  };
  return {region,world,pilot,run,navy:[patrol('n1',-200),patrol('n2',200)],raiders:findMissionEntities(region,run,'raiders'),ward:findMissionEntities(region,run,'relief')[0]};
}
function advance(c,seconds){for(let i=0;i<seconds*30;i++){moveMissionEntities(c.region,c.run,1/30);tickRegion(c.region,1/30);tickPilotSides(c.pilot,1/30);}}

test('the side of a story mission is derived: explicit side, else the navy its reputation favours; contracts have none here',()=>{
  assert.equal(missionSide(definition),'narn');
  assert.equal(missionSide({...definition,side:'centauri'}),'centauri');
  assert.equal(missionSide({...definition,kind:'contract'}),null);
  assert.equal(missionSide({id:'x',nodes:{a:{onSuccess:'b'}}}),null);
});

test('during the escort the Narn navy forgives a stray hit, ignores the pilot and shows friendly on the chart',()=>{
  const c=escortScene();
  advance(c,1);
  const account=c.pilot.account;
  assert.equal(account.missionSide?.faction,'narn','the run stamps its side');
  assert.equal(hostilityReason(c.world,'narn',account),null,'the side overrides a grudge and another contract side');
  assert.deepEqual(systemStance(c.world,'narn',account),{stance:'friendly',reason:"Narn Regime friendly: you're flying their mission"});
  assert.equal(hostilityReason(c.world,'narn',{...account,missionSide:undefined})?.reason,'you attacked their ships','without the mission the grudge stands');
  reactToAttack(c.world,c.navy[0],c.pilot,500,true);
  delete account.attackedFactions;
  reactToAttack(c.world,c.navy[0],c.pilot,40);
  assert.equal(account.attackedFactions?.narn,undefined,'a stray hit does not mark the mission side');
  advance(c,15);
  assert.ok(c.navy.every(ship=>ship.aggressor!==c.pilot.id),'no Narn ship targets the pilot');
});

test('the Narn navy engages the raiders and keeps the target',()=>{
  const c=escortScene();
  advance(c,6);
  const ids=new Set(c.raiders.map(r=>r.id));
  assert.ok(c.navy.some(ship=>ids.has(ship.npcTarget)),'a patrol ship targets a raider');
  const before=c.raiders.reduce((sum,r)=>sum+r.hull+r.armor+r.shield,0);
  advance(c,25);
  assert.ok(c.raiders.reduce((sum,r)=>sum+r.hull+r.armor+r.shield,0)<before || c.raiders.some(r=>r.destroyed||r.hull<=0),'the raiders take damage from the navy');
});

test('a mission that opts out (sideHelp holds): the side stays friendly and forgiving, but its navy leaves the raiders to the pilot',()=>{
  const c=escortScene({...definition,sideHelp:'holds'});
  const before=c.raiders.reduce((sum,r)=>sum+r.hull+r.armor+r.shield,0);
  advance(c,31);
  assert.equal(c.pilot.account.missionSide?.faction,'narn','the run still stamps its side');
  assert.equal(hostilityReason(c.world,'narn',c.pilot.account),null,'the side still overrides a grudge');
  const ids=new Set(c.raiders.map(r=>r.id));
  assert.ok(c.navy.every(ship=>!ids.has(ship.npcTarget)&&!ids.has(ship.assistTarget)),'no patrol ship targets a raider');
  assert.equal(c.raiders.reduce((sum,r)=>sum+r.hull+r.armor+r.shield,0),before,'the raiders take no damage from the navy');
});

test('one tolerance rule: a share of one ship, whatever the hull; kills count; decay; self-defence and ward defence do not; heat uses the same rule',()=>{
  const world=createRegion().get('new_harbor');addPilot(world,'p','P');const pilot=world.pilots.get('p'),account=pilot.account;
  const ship=(maxHull,extra={})=>({id:'s'+Math.random(),name:'Ship',kind:'patrol',faction:'narn',fleetFaction:'narn',hullId:'frazi',aggressor:null,alertSeconds:0,hull:maxHull,maxHull,armor:0,maxArmor:0,shield:0,maxShield:0,...extra});
  const civilian=(extra={})=>ship(300,{kind:'freighter',faction:'civilian',fleetFaction:undefined,legalRole:'civilian',...extra});
  const reset=()=>{delete account.attackedFactions;account.grudge={};account.localHeat={};};
  // one stray hit: a fighter (60 hull), a frigate (1200) and a civilian (300), each 20% of that ship, then 10%
  for(const [victim,hit] of [[ship(60),12],[ship(1200),240],[civilian(),60]]){
    reset();reactToAttack(world,victim,pilot,hit);
    assert.equal(account.attackedFactions?.narn,undefined,'one stray hit marks nothing');
    assert.equal(account.localHeat[world.systemId]??0,0,'and leaves no heat');
  }
  // sustained fire past 25 percent of ONE ship (any hull) counts; the same function gates heat
  reset();for(let i=0;i<2;i++)reactToAttack(world,ship(1200),pilot,150);
  assert.ok(account.attackedFactions.narn>0,'two frigate hits of 12.5% each pass a quarter of a ship');
  reset();for(let i=0;i<3;i++)reactToAttack(world,civilian({name:'C'+i}),pilot,40);
  assert.ok(account.localHeat[world.systemId]>0,'sustained fire on civilians earns heat');
  // a kill counts at once
  reset();reactToAttack(world,ship(1200),pilot,1,true);assert.ok(account.attackedFactions.narn>0);
  reset();reactToAttack(world,civilian(),pilot,1,true);assert.ok(account.localHeat[world.systemId]>0,'killing a civilian earns heat');
  // decay: a full meter drains in GRUDGE_DECAY_SECONDS
  reset();account.grudge={narn:GRUDGE_THRESHOLD*.99};tickPilotSides(pilot,GRUDGE_DECAY_SECONDS);assert.equal(account.grudge.narn,undefined);
  reset();reactToAttack(world,ship(100),pilot,GRUDGE_THRESHOLD*50);tickPilotSides(pilot,GRUDGE_DECAY_SECONDS/2);reactToAttack(world,ship(100),pilot,GRUDGE_THRESHOLD*50);
  assert.equal(account.attackedFactions?.narn,undefined,'hits spread over time decay below the threshold');
  // self-defence: the victim is attacking the pilot, or attacking a ward of an active mission
  reset();assert.equal(deliberateAttack(world,pilot,ship(100,{aggressor:'p',alertSeconds:5}),500,true),false,'it is attacking the pilot');
  const ward={id:'ward',missionEntity:true,missionHostile:false};world.traffic.push(ward);
  assert.equal(deliberateAttack(world,pilot,ship(100,{npcTarget:'ward'}),500,true),false,'it is attacking a ward the pilot protects');
  assert.equal(account.attackedFactions?.narn,undefined);
});
