import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceBountyHunters,huntChance,launchBountyHunters,launchPsiWing} from './bounty-hunters.mjs';
import {addPilot,createWorld} from './flight.mjs';
import {moveAlertTraffic,reactToAttack,trafficSnapshot,trafficWeapon} from './flight-traffic.mjs';
import {withdrawalGateActivity,moveWithdrawingRaiders} from './gate-withdrawal.mjs';
import {trainingResponse} from './flight-combat.mjs';
import {advanceBoarding,boardPirate,resolvePrizeDamage} from './boarding.mjs';
import {negotiateWithdrawal} from './npc-parley.mjs';
import {recordNpcDestruction} from './pilot-record.mjs';
import {legalView} from './space-law.mjs';
import {encounterPositionClear} from './encounter-locations.mjs';
import {SYSTEM_RADIUS} from './outer-asteroids.mjs';
import {systemBodies} from './system-bodies.mjs';

function setup(){
  const world=createWorld('new_harbor');
  for(const id of ['ace','wing'])addPilot(world,id,id);
  const [pilot,wing]=world.pilots.values();
  Object.assign(pilot,{name:'Aster',x:5400,y:150,z:1800,legalId:'private-pilot-key',speed:0});
  Object.assign(wing,{x:pilot.x+50,y:pilot.y,z:pilot.z});
  pilot.account.localHeat={new_harbor:2};
  return {world,pilot,wing};
}
const draws=(...sequence)=>()=>sequence.shift() ?? 0;

test('only a local warrant in open space draws a hunter; heat and civilian losses escalate risk',()=>{
  const {world,pilot}=setup();
  assert.equal(huntChance(pilot.account,'epsilon'),0);
  const baseline=huntChance(pilot.account,world.systemId);
  pilot.account.localHeat.new_harbor=7;
  assert.ok(huntChance(pilot.account,world.systemId)>baseline);
  pilot.account.localHeat.new_harbor=2;
  pilot.account.combatRecord={civilianKills:3};
  assert.ok(huntChance(pilot.account,world.systemId)>baseline);
  Object.assign(pilot,{x:world.gate.x,y:world.gate.y,z:world.gate.z});
  advanceBountyHunters(world,90,moveAlertTraffic,()=>0);
  assert.equal(world.raiders?.length ?? 0,0);
  Object.assign(pilot,{x:6500,y:0,z:0});
  advanceBountyHunters(world,40,moveAlertTraffic,()=>0);
  assert.equal(world.raiders?.length ?? 0,0);
  advanceBountyHunters(world,5,moveAlertTraffic,draws(0,.15,.8));
  assert.equal(world.raiders.length,1);
  assert.equal(world.raiders[0].aggressor,pilot.id);
  assert.match(pilot.account.lawNotice,/I hold your warrant/);
  assert.equal(pilot.account.bountyChecks.new_harbor,180);
});

test('the gate opens for an inbound team and an edge interceptor closes from the rim; only its named pilot is engaged',()=>{
  const {world,pilot,wing}=setup();
  const [ship]=launchBountyHunters(world,pilot,draws(.4,.9));
  assert.ok(withdrawalGateActivity(world));
  const gateZ=ship.z;
  advanceBountyHunters(world,4,moveAlertTraffic);
  assert.ok(ship.z!==gateZ);
  assert.equal(ship.inTransit,false);
  const [edge]=launchBountyHunters(world,pilot,draws(.6,.1,.5));
  assert.ok(Math.hypot(edge.x,edge.y,edge.z)>SYSTEM_RADIUS*.95);
  const distance=()=>Math.hypot(edge.x-pilot.x,edge.y-pilot.y,edge.z-pilot.z),initial=distance();
  advanceBountyHunters(world,1,moveAlertTraffic);
  assert.ok(distance()<initial-300);
  reactToAttack(world,edge,wing,1e6);// a deliberate attack (heat is charged only past the tolerance rule)
  assert.equal(edge.aggressor,pilot.id);
  reactToAttack(world,edge,pilot,1e6);
  assert.equal(pilot.account.localHeat.new_harbor,2);
  assert.equal(wing.account.localHeat.new_harbor,1);
  // Stage a ready pass facing the mark, independent of the original approach bearing.
  Object.assign(edge,{x:pilot.x,y:pilot.y,z:pilot.z-160,yaw:0,pitch:0,responseDelay:0});
  const shields=wing.shield;
  trainingResponse(world,.05);
  assert.ok(world.shots.some(s=>s.ownerId===edge.id));
  assert.equal(wing.shield,shields);
  const view=trafficSnapshot(world).find(s=>s.id===edge.id);
  assert.equal(view.bountyTargetId,pilot.id);
  assert.ok(!JSON.stringify(view).includes(pilot.legalId));
  pilot.account.localHeat.new_harbor=0;
  advanceBountyHunters(world,.05,moveAlertTraffic);
  assert.equal(edge.withdrawal,'approach');
  assert.equal(edge.aggressor,null);
});

test('warrant and Psi formations arrive near the rim clear of Mars',()=>{
  const world=createWorld('sol');
  addPilot(world,'ace','Aster');
  const pilot=world.pilots.get('ace'),mars=systemBodies('sol').find(body=>body.id==='mars');
  Object.assign(pilot,{x:mars.x*.75,y:mars.y,z:mars.z*.75});
  pilot.account.localHeat={sol:2};
  const bounty=launchBountyHunters(world,pilot,draws(.99,.1,.5));
  const psi=launchPsiWing(world,pilot,draws(.99,.1,.5),{kind:'elite'});
  assert.equal(bounty.length,3);
  assert.equal(psi.length,4);
  for(const ship of [...bounty,...psi]){
    const radius=Math.hypot(ship.x,ship.y,ship.z);
    assert.ok(radius>SYSTEM_RADIUS*.95 && radius<SYSTEM_RADIUS);
    assert.ok(encounterPositionClear(world,ship,65));
  }
});

test('rare groups carry stronger ships; bribes bind the whole flight, survive storage rejection, and never clear the local warrant',()=>{
  const {world,pilot,wing}=setup();
  const ships=launchBountyHunters(world,pilot,draws(.98,.1)),[captain]=ships;
  assert.equal(ships.length,3);assert.equal(captain.captainTier,'champion');
  assert.ok(trafficWeapon(captain).damage>trafficWeapon(ships[1]).damage);
  for(const [i,s] of ships.entries())Object.assign(s,{x:pilot.x+i*20,y:pilot.y,z:pilot.z+80});
  pilot.account.credits=200;
  const hail={id:captain.id,kind:'traffic'};
  assert.equal(negotiateWithdrawal(world,wing,hail,0).withdrawalOffer,undefined);
  const offer=negotiateWithdrawal(world,pilot,hail,0).withdrawalOffer;
  const pay={...offer,action:'pay-withdrawal'};
  assert.match(negotiateWithdrawal(world,pilot,pay,1,()=>{throw Error();}).line,/could not be recorded/);
  assert.ok(ships.every(s=>s.aggressor===pilot.id && !s.withdrawal));
  assert.equal(pilot.account.credits,200);
  negotiateWithdrawal(world,pilot,pay,2);
  assert.equal(pilot.account.credits,200-offer.price);
  assert.ok(ships.every(s=>s.aggressor===null && s.withdrawal==='approach'));
  negotiateWithdrawal(world,pilot,pay,3);
  assert.equal(pilot.account.credits,200-offer.price);assert.equal(pilot.account.localHeat.new_harbor,2);
  for(let i=0;i<3500 && world.raiders.length;i++)moveWithdrawingRaiders(world,.1);
  assert.equal(world.raiders.length,0);
});

test('hunter payments work at any in-system distance after gate arrival',()=>{
  const {world,pilot}=setup();pilot.account.credits=200;
  const [hunter]=launchBountyHunters(world,pilot,draws(.1,.9,.5));
  const hail={id:hunter.id,kind:'traffic'};
  assert.equal(hunter.inTransit,true);
  assert.match(negotiateWithdrawal(world,pilot,hail,100).line,/Gate interference/);
  hunter.inTransit=false;hunter.x=pilot.x+30000;hunter.z=pilot.z+10000;
  const offer=negotiateWithdrawal(world,pilot,hail,101).withdrawalOffer;
  assert.ok(offer);const before=pilot.account.credits;
  hunter.x=pilot.x-30000;
  assert.match(negotiateWithdrawal(world,pilot,{...offer,action:'pay-withdrawal'},102).line,/received/);
  assert.equal(pilot.account.credits,before-offer.price);assert.equal(hunter.withdrawal,'approach');
  assert.doesNotMatch(hunter.bountyHail,/1\.8 km/);
});

test('a disabled champion hunter can be boarded for a tiered prize and credits; self-defence adds no heat or raider commendation',()=>{
  const {world,pilot}=setup();
  const [hunter,guard]=launchBountyHunters(world,pilot,draws(.99,.1));
  hunter.hull=Math.floor(hunter.maxHull*.08);
  resolvePrizeDamage(world,hunter,hunter.maxHull);
  assert.ok(world.traffic.includes(hunter));
  Object.assign(pilot,{x:hunter.x,y:hunter.y,z:hunter.z});
  world.randomPrize=()=>0;
  const seals=[];world.sealLoot=(member,prize)=>{seals.push(prize);};
  const credits=pilot.account.credits;
  boardPirate(world,pilot,{action:'plunder',targetId:hunter.id},100);
  advanceBoarding(world,undefined,10000);
  assert.equal(hunter.boardingState,'plundered');
  assert.ok(pilot.account.credits>credits);
  assert.ok(seals.some(s=>s.captainTier==='champion'));
  guard.hull=0;
  recordNpcDestruction(world,pilot.account,guard,20,pilot.legalId);
  assert.equal(pilot.account.combatRecord.kills,1);
  assert.equal(pilot.account.combatRecord.civilianKills,0);
  assert.equal(pilot.account.localHeat.new_harbor,2);
});
