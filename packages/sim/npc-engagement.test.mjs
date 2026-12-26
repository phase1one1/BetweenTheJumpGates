// NPC engagement (npc-engagement.mjs), against real worlds, real fleet hulls and the real contract board and mission system.
import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot,createWorld} from './flight.mjs';
import {moveAlertTraffic,npcTacticalPolicy,trafficWeapon} from './flight-traffic.mjs';
import {missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {place,newRegion} from './mission-autoplay-support.mjs';
import {npcLimits} from './npc-performance.mjs';
import {BREAK_OFF_HULL_FRACTION,acquirePilotTarget,deliberateAttack,pilotOnOtherSide,sensorRange,tickPilotSides} from './npc-engagement.mjs';

const WAR=[{id:'war',a:'narn',b:['centauri'],kind:'war',clashes:true,theaters:[],borderOnly:false,maxSide:0,intervalScale:1}];
function arena({hullId='vorchan',faction,kind='escort',range=3500,pirate=false}={}){
  const world=createWorld('new_harbor');world.belligerents=WAR;
  addPilot(world,'p','Pilot');
  const pilot=world.pilots.get('p');Object.assign(pilot,{x:18000,y:0,z:18000,docked:false});
  const craft={id:'hostile',name:'Hostile',kind,hullId,maxHull:200,hull:200,maxShield:0,shield:0,maxArmor:0,armor:0,fleetFaction:faction,faction,
    x:pilot.x,y:pilot.y,z:pilot.z-range,aggressor:null,alertSeconds:0,responseDelay:0,legalRole:pirate?'pirate':undefined};
  world.ambientTraffic.push(craft);
  return {world,pilot,craft};
}

test('a hostile pirate engages a visible pilot on sight at about 3.5 km, and not beyond its sensor range',()=>{
  const near=arena({faction:'outlaw',kind:'raider',pirate:true,range:3500});
  const range=trafficWeapon(near.craft).range;
  assert.ok(sensorRange(range)>=3500,'sensor range '+sensorRange(range));
  assert.equal(acquirePilotTarget(near.world,near.craft,range,{pirate:true})?.id,'p');
  assert.equal(near.craft.aggressor,'p');
  const far=arena({faction:'outlaw',kind:'raider',pirate:true,range:sensorRange(range)+500});
  assert.equal(acquirePilotTarget(far.world,far.craft,range,{pirate:true}),null);
});

test('outlaw registration does not make a smuggler attack, but pirates still acquire',()=>{
  const {world,pilot,craft}=arena({faction:'outlaw',range:1000});
  const range=trafficWeapon(craft).range;
  craft.legalRole='smuggler';
  assert.equal(acquirePilotTarget(world,craft,range),null);
  delete craft.legalRole; // older fleet members may not yet have a captain role
  assert.equal(acquirePilotTarget(world,craft,range,{smuggler:true}),null);
  assert.equal(acquirePilotTarget(world,craft,range,{pirate:true})?.id,pilot.id);
});

test('a warring navy ignores a neutral pilot, and attacks one on the other side',()=>{
  const {world,pilot,craft}=arena({faction:'centauri'});
  const range=trafficWeapon(craft).range;
  assert.equal(pilotOnOtherSide(world,craft,pilot),false);
  assert.equal(acquirePilotTarget(world,craft,range),null,'a neutral pilot is left alone');
  // each way onto the other side
  const victim={id:'v',faction:'centauri',fleetFaction:'centauri',maxHull:100,maxArmor:0,maxShield:0,aggressor:null,alertSeconds:0};
  deliberateAttack(world,pilot,victim,10);
  assert.equal(pilotOnOtherSide(world,craft,pilot),false,'one stray hit is tolerated');
  deliberateAttack(world,pilot,victim,30);
  assert.equal(pilotOnOtherSide(world,craft,pilot),true,'attacked it recently');
  tickPilotSides(pilot,1e6);
  assert.equal(pilotOnOtherSide(world,craft,pilot),false,'the memory fades');
  pilot.account.contractSide={faction:'narn',seconds:5};
  assert.equal(pilotOnOtherSide(world,craft,pilot),true,'flying a contract for the enemy');
  delete pilot.account.contractSide;
  pilot.account.missionStanding={narn:60};
  assert.equal(pilotOnOtherSide(world,craft,pilot),true,'allied with the enemy');
  pilot.account.missionStanding={centauri:-30};
  assert.equal(pilotOnOtherSide(world,craft,pilot),true,'hostile standing');
  assert.equal(acquirePilotTarget(world,craft,range)?.id,'p');
  // friendly or neutral ships never start a fight
  const friendly=arena({faction:'earth'});
  friendly.pilot.account.missionStanding={narn:60};
  assert.equal(acquirePilotTarget(friendly.world,friendly.craft,range),null);
});

test('a ship outranged by the pilot closes the gap at its closing throttle (bounded by its hull), then makes attack runs',()=>{
  const {world,craft,pilot}=arena({hullId:'vorchan',faction:'centauri',range:3300});
  Object.assign(craft,{aggressor:'p',alertSeconds:15});
  const limits=npcLimits(craft),start={x:craft.x,z:craft.z};
  moveAlertTraffic(world,craft,1);
  const moved=Math.hypot(craft.x-start.x,craft.z-start.z);
  assert.ok(moved>0 && moved<=limits.accel*1.01,'first second is limited by the ship acceleration: '+moved+' vs '+limits.accel);
  let peak=0;
  for(let i=0;i<400 && craft.closingGap!==false;i++){moveAlertTraffic(world,craft,.25);peak=Math.max(peak,craft.speed);}
  assert.ok(peak>limits.speedLimit*.8 && peak<=limits.speedLimit*1.001,'closing speed '+peak+' tops out at the hull limit '+limits.speedLimit);
  assert.equal(craft.closingGap,false,'the gap closes');
  moveAlertTraffic(world,craft,.25);
  assert.ok(craft.strafe,'a Vorchan flies attack runs once inside range');
  assert.ok(Math.hypot(craft.x-pilot.x,craft.y-pilot.y,craft.z-pilot.z)<trafficWeapon(craft).range);
});

test('below the hull threshold an armed ship breaks off for the gate; a disabled one cannot',()=>{
  const {world,craft}=arena({hullId:'starfury',faction:'earth',range:800});
  Object.assign(craft,{aggressor:'p',alertSeconds:15,hull:craft.maxHull*(BREAK_OFF_HULL_FRACTION-.03)});
  moveAlertTraffic(world,craft,.1);
  assert.equal(craft.withdrawal,'approach');assert.equal(craft.aggressor,null);
  const stuck=arena({hullId:'starfury',faction:'earth',range:800});
  Object.assign(stuck.craft,{aggressor:'p',alertSeconds:15,hull:stuck.craft.maxHull*.1,disabled:true});
  moveAlertTraffic(stuck.world,stuck.craft,.1);
  assert.equal(stuck.craft.withdrawal,undefined);
});

// ---- real contract board: a fleeing marked ship fails an intercept contract; killing it first wins ----
function contractGame(){
  const region=newRegion(),world=region.get('epsilon');
  addPilot(world,'ace','Ace');
  const pilot=world.pilots.get('ace');pilot.legalId='seat:ace';pilot.account.credits=1000;
  const definitions=[...missionDefinitions,...generateMissionContracts('contracts-test',2258,0,{flags:{}})];
  advanceMissionSystem(region,0,definitions);
  place(region,pilot,'epsilon',{portId:'station'});
  const intercept=definitions.find(def=>def.kind==='contract'&&def.contract.variant==='intercept'&&def.contact.portId==='station');
  assert.ok(intercept,'no intercept contract at Babylon 5');
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:intercept.id,offerRevision:region.missionGraph.worldRevision},definitions),region.missionGraph.notice);
  const run=region.missionGraph.runs.at(-1);
  const ships=()=>region.get(intercept.contract.workSystemId).traffic.filter(ship=>ship.missionRun===run.id);
  return {region,pilot,definitions,run,ships};
}

test('intercept contract: a damaged marked raider flees through the gate and the contract fails',()=>{
  const game=contractGame();
  advanceMissionSystem(game.region,1,game.definitions);
  const marked=game.ships().filter(ship=>ship.missionFlees);
  assert.ok(marked.length>0,'rank-scaled intercept ships carry missionFlees');
  for(const ship of marked)Object.assign(ship,{hull:ship.maxHull*(BREAK_OFF_HULL_FRACTION-.03),shield:0,armor:0});
  for(let i=0;i<400 && game.run.stage==='active';i++)advanceMissionSystem(game.region,1,game.definitions);
  assert.equal(game.run.stage,'failure','the marked ships got away');
  assert.ok(game.run.escaped>=1);
  assert.match(game.pilot.account.missionResult.effects.join(' '),/escaped/);
});

test('intercept contract: killing the damaged raider before it escapes wins',()=>{
  const game=contractGame();
  advanceMissionSystem(game.region,1,game.definitions);
  // The freighters they rob are in the same run, and stay out of it.
  const raiders=()=>game.ships().filter(ship=>ship.faction==='outlaw');
  assert.ok(raiders().length>0,'the contract has raiders');
  for(const ship of raiders())Object.assign(ship,{hull:ship.maxHull*(BREAK_OFF_HULL_FRACTION-.03),shield:0,armor:0});
  advanceMissionSystem(game.region,1,game.definitions);
  assert.ok(raiders().every(ship=>ship.missionFleeing),'they break off');
  for(const ship of raiders())Object.assign(ship,{hull:0,destroyed:true});
  for(let i=0;i<5 && game.run.stage==='active';i++){
    advanceMissionSystem(game.region,1,game.definitions);
    // The flight is down and the pay is safe. Something heavier may be on its way: leave it.
    if(game.run.node==='warned')game.pilot.docked=true;
  }
  assert.equal(game.run.stage,'success');
});

test('saves from before this change still run: a ship without the new fields behaves as before',()=>{
  const {world,craft}=arena({hullId:'starfury',faction:'earth',range:900});
  Object.assign(craft,{aggressor:'p',alertSeconds:15});
  assert.equal(craft.closingGap,undefined);
  assert.doesNotThrow(()=>moveAlertTraffic(world,craft,.1));
});
