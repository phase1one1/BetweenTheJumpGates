import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,addPilot} from './flight.mjs';
import {advanceBountyHunters} from './bounty-hunters.mjs';
import {moveAlertTraffic} from './flight-traffic.mjs';
import {negotiateWithdrawal} from './npc-parley.mjs';
import {publicEnemy,standingBand} from './faction-standing.mjs';
import {setWorldAccessContext} from './consequences.mjs';
import {worldRegions} from './world-region.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {settleStanding,contractStandingNote} from './mission-standing-effects.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {systemNavy} from './npc-engagement.mjs';

function setup(system='new_harbor'){
  const world=createWorld(system);addPilot(world,'pilot','Pilot');
  const pilot=world.pilots.get('pilot');
  Object.assign(pilot,{x:6500,y:0,z:0,docked:false});
  pilot.account.missionStanding={narn:-90};pilot.account.credits=500;
  return {world,pilot};
}
const tick=(world,seconds)=>advanceBountyHunters(world,seconds,moveAlertTraffic,()=>0);

test('public enemy is a separate boundary and does not change the existing band',()=>{
  assert.equal(publicEnemy(-89),false);assert.equal(publicEnemy(-90),true);
  assert.equal(standingBand(-90),'enemy');assert.equal(standingBand(-60),'enemy');
});

test('veteran pursuit crosses borders, ends after a bounded chase, and observes respite',()=>{
  const {world,pilot}=setup();assert.notEqual(systemNavy(world),'narn');pilot.account.missionStanding.narn=-89;
  tick(world,100);assert.equal(world.raiders.length,0);
  pilot.account.missionStanding.narn=-90;
  tick(world,45);assert.equal(world.raiders.length,2);
  const hunters=[...world.raiders];assert.ok(hunters.every(s=>s.captainTier==='veteran'&&s.standingHunterFaction==='narn'));
  tick(world,120);assert.ok(hunters.every(s=>s.withdrawal));
  world.raiders=[];tick(world,179);assert.equal(world.raiders.length,0);
  tick(world,1);assert.equal(world.raiders.length,2);
});

test('standing hunters accept payment without a warrant and stand down when reputation recovers',()=>{
  const {world,pilot}=setup();tick(world,45);
  const [ship]=world.raiders;ship.inTransit=false;
  const offer=negotiateWithdrawal(world,pilot,{kind:'traffic',id:ship.id},1).withdrawalOffer;
  assert.ok(offer);negotiateWithdrawal(world,pilot,{...offer,action:'pay-withdrawal'},2);
  assert.ok(world.raiders.every(s=>s.withdrawal));assert.equal(pilot.account.missionStanding.narn,-90);
  world.raiders=[];pilot.account.bountyChecks.standing=0;tick(world,1);
  pilot.account.missionStanding.narn=-89;tick(world,1);
  assert.ok(world.raiders.every(s=>s.withdrawal));
});

test('sanctuary, replay and an enrolled real story mission suppress standing hunters',()=>{
  const sanctuary=setup('epsilon');tick(sanctuary.world,200);assert.equal(sanctuary.world.raiders.length,0);
  const {world,pilot}=setup();worldRegions.set(world,{trainingReplay:true});tick(world,200);assert.equal(world.raiders.length,0);
  worldRegions.delete(world);
  const definition=missionDefinitions.find(d=>d.kind!=='contract');assert.ok(definition);
  setWorldAccessContext(world,()=>({runs:[{stage:'active',definitionSnapshot:definition,members:[{id:pilot.id}]}]}));
  tick(world,200);assert.equal(world.raiders.length,0);
});

test('protected approaches and a mission-side truce end standing pursuit',()=>{
  const {world,pilot}=setup();tick(world,45);
  Object.assign(pilot,{x:world.gate.x,y:world.gate.y,z:world.gate.z});tick(world,1);
  assert.ok(world.raiders.every(s=>s.withdrawal));
  world.raiders=[];pilot.account.bountyChecks.standing=0;
  Object.assign(pilot,{x:6500,y:0,z:0});pilot.account.missionSide={faction:'narn',seconds:60};
  tick(world,50);assert.equal(world.raiders.length,0);
});

test('real Babylon 5 survey repairs Ranger standing and relief escort repairs the lowest faction',()=>{
  const all=Array.from({length:8},(_,epoch)=>generateMissionContracts('standing-test',2258,epoch,{flags:{}})).flat();
  const survey=all.find(d=>d.contact.portId==='station'&&d.contract.variant==='observation');
  const relief=all.find(d=>d.contact.portId==='station'&&d.contract.variant==='convoy');
  assert.ok(survey);assert.ok(relief);
  const account={missionStanding:{ranger:-95,narn:-50}};
  assert.match(contractStandingNote(survey.contract,account),/Rangers/);
  settleStanding(account,{stage:'success',definitionSnapshot:survey},[]);assert.equal(account.missionStanding.ranger,-85);
  settleStanding(account,{stage:'failure',definitionSnapshot:relief},[]);assert.equal(account.missionStanding.ranger,-85);
  settleStanding(account,{stage:'success',definitionSnapshot:relief},[]);assert.equal(account.missionStanding.ranger,-75);
});
