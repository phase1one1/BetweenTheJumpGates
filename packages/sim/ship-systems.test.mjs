import assert from 'node:assert/strict';
import test from 'node:test';
import {attachRestrictedSystems} from '../../apps/server/restricted-systems.mjs';
import {boardingChance} from './boarding.mjs';
import {describeLoadout,outfitStock,replacementFit} from './flight-content.mjs';
import {serviceScreen} from './flight-combat.mjs';
import {addPilot,tick} from './flight.mjs';
import {gateChargeSeconds,vortexSeconds} from './jump-timing.mjs';
import {serviceOrder} from './port-services.mjs';
import {createRegion,locate,regionalState,requestJump,tickRegion} from './regional.mjs';
import {placeAtSlot} from './gate-test-support.mjs';

function setup(systemId='epsilon',fit) {
  const region=createRegion();
  attachRestrictedSystems(region);
  const world=region.get(systemId);
  addPilot(world,'captain','Test Captain',fit);
  const pilot=world.pilots.get('captain');
  pilot.account.credits=1_000;
  return {region,world,pilot};
}

test('retail systems change plating, marine boarding odds and powered flight without losing the old fit format',()=>{
  const {world,pilot}=setup();
  Object.assign(pilot,{docked:true,portId:'station'});
  const original=describeLoadout(pilot.loadoutId);
  const legacy=describeLoadout(original.id+'~pulseHead~courierScreen');
  assert.equal(legacy.primary.id,'pulse');
  const oldSpeed=pilot.speedLimit,oldAcceleration=pilot.ratedAcceleration;
  for(const [i,outfitId] of ['portMarines','ablativePlating','courierDrive','fusionReactor'].entries())
    serviceOrder(pilot,{id:i+1,action:'buyOutfit',outfitId},world);
  const fit=describeLoadout(pilot.loadoutId);
  assert.equal(pilot.account.credits,755);
  assert.equal(pilot.maxArmor,original.armor+22);
  assert.equal(boardingChance({},pilot),.45);
  assert.equal(fit.drive.reactorAvailableW,original.drive.reactorAvailableW+6_000_000);
  pilot.shield=0;
  serviceScreen(pilot,1);
  assert.ok(pilot.shield>original.recharge*pilot.allocation.defenses);
  pilot.docked=false;
  tick(world,1/30);
  assert.ok(pilot.speedLimit>oldSpeed);
  assert.ok(pilot.ratedAcceleration>oldAcceleration);
});

test('scanner coverage and live ship intel follow the installed rating and private access',()=>{
  const base=describeLoadout();
  const short=replacementFit(base,'gateScanner');
  const long=replacementFit(base,'listeningArray_u');
  const {world,region,pilot}=setup('epsilon',short.id);
  const spur=region.get('meridian_spur');
  addPilot(spur,'signal','Survey Pilot');
  assert.equal(regionalState(region,pilot.id).scannerHops,1);
  assert.ok(!regionalState(region,pilot.id).shipIntel.some(record=>record.systemId===spur.systemId));
  pilot.loadoutId=long.id;
  assert.equal(long.scanLimit,14);
  const live=()=>regionalState(region,pilot.id).shipIntel.find(record=>record.systemId===spur.systemId);
  assert.ok(live().contacts.some(contact=>contact.name==='Survey Pilot'));
  spur.pilots.get('signal').docked=true;
  assert.ok(!live().contacts.some(contact=>contact.name==='Survey Pilot'));
  const restricted=region.get('valens_passage');
  world.pilots.delete(pilot.id);
  restricted.pilots.set(pilot.id,pilot);
  const homeVisible=()=>regionalState(region,pilot.id).shipIntel.some(record=>record.systemId==='vorlon_homeworld');
  assert.equal(homeVisible(),false);
  pilot.account.patrons={compact:'vorlon'};
  assert.equal(homeVisible(),true);
});

test('a multi-hop drive needs a gate and revalidates clearance before transit',()=>{
  const fit=replacementFit(describeLoadout(),'courierDrive');
  const {region,world,pilot}=setup('epsilon',fit.id);
  const request={destination:'meridian_spur'};
  requestJump(world,pilot.id,request);
  // A request from anywhere now starts autopilot staging instead of being refused for range.
  assert.deepEqual(pilot.gateStage.path,['new_harbor','meridian_spur']);
  assert.equal(pilot.jump,undefined);
  placeAtSlot(world,pilot);
  // Two hops now fly the hyperspace lane (about 24 s on the Courier drive) instead of swapping instantly.
  for(let i=0;i<(gateChargeSeconds+1)*30;i++)tickRegion(region,1/30);
  assert.equal(pilot.jump.phase,'hyperspace');
  for(let i=0;i<80*30 && pilot.jump;i++)tickRegion(region,1/30);
  assert.equal(locate(region,pilot.id).systemId,'meridian_spur');
  for(let i=0;i<vortexSeconds*30;i++)tickRegion(region,1/30);
  const approach=region.get('valens_passage');
  locate(region,pilot.id).pilots.delete(pilot.id);
  approach.pilots.set(pilot.id,pilot);
  placeAtSlot(approach,pilot);
  pilot.account.patrons={compact:'vorlon'};
  requestJump(approach,pilot.id,{destination:'vorlon_homeworld'});
  assert.ok(pilot.gateStage);
  delete pilot.account.patrons.compact;
  for(let i=0;i<gateChargeSeconds*30;i++)tickRegion(region,1/30);
  assert.equal(locate(region,pilot.id),approach);
  assert.match(pilot.jumpMessage,/Clearance withdrawn/);
});

test('compact signature hardware must be earned and an authorized pilot can still fit an owned item',()=>{
  const {region,world,pilot}=setup();
  const startId=pilot.loadoutId;
  Object.assign(pilot,{docked:true,portId:'station'});
  const buy=(id,outfitId,local)=>serviceOrder(pilot,{id,action:'buyOutfit',outfitId},local);
  buy(1,'phaseDrive',world);
  assert.equal(pilot.loadoutId,startId);
  const zhadum=region.get('zhadum');
  pilot.portId=zhadum.privatePort.id;
  buy(2,'phaseDrive',zhadum);
  assert.equal(pilot.account.credits,1_000);
  pilot.account.patrons={compact:'shadow'};
  buy(3,'phaseDrive',zhadum);
  assert.equal(pilot.loadoutId,startId);
  assert.match(pilot.account.receipt,/unavailable at this dealer/);
  pilot.account.items=[{id:'old-compact-reward',template:'hardware',outfitId:'phaseDrive',permit:'shadow',name:'Phase drive'}];
  serviceOrder(pilot,{id:4,action:'fitItem',itemId:'old-compact-reward'},zhadum);
  assert.equal(describeLoadout(pilot.loadoutId).jumpHops,4);
  assert.equal(pilot.account.credits,1_000);
  assert.ok(!outfitStock.some(item=>item.id==='phaseDrive_u'));
  assert.equal(replacementFit(describeLoadout(startId),'houseDrive').jumpHops,3);
});
