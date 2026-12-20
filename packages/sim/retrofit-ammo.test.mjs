import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,addPilot} from './flight.mjs';
import {resolvePilotLoadout} from './flight-content.mjs';
import {serviceOrder} from './port-services.mjs';
import {mountMagazine} from './mount-controls.mjs';

function dock(){
  const world=createWorld('epsilon');world.testMode=true;
  addPilot(world,'c','Captain','meridian-courier');
  const pilot=world.pilots.get('c');pilot.docked=true;pilot.portId='station';pilot.account.credits=1000;
  const order=(id,action,fields={})=>serviceOrder(pilot,{id,action,...fields,expectedShipId:pilot.account.activeShipId,
    expectedShipGeneration:pilot.account.activeShipGeneration,expectedRevision:pilot.account.activeRetrofit?.revision??0},world);
  const rounds=mountId=>{const fit=resolvePilotLoadout(pilot);return mountMagazine(pilot,fit,fit.weaponGroups.secondary.find(w=>w.mountId===mountId));};
  return {pilot,order,rounds};
}

test('buying a weapon into the retrofit port keeps the flank coilgun magazine; the new gun starts empty',()=>{
  const {pilot,order,rounds}=dock();
  assert.equal(rounds('flank'),30);
  order(1,'installRetrofit',{optionId:'gun'});
  order(2,'buyOutfit',{outfitId:'railgun',mountId:'retrofit-port'});
  assert.equal(resolvePilotLoadout(pilot)?.weaponGroups.secondary.find(w=>w.mountId==='retrofit-port')?.id,'tungstenRail');
  assert.equal(rounds('flank'),30,'coilgun rounds untouched');
  assert.equal(rounds('retrofit-port'),0,'new magazine stays empty until an ammunition order');
  assert.equal(pilot.ammo,30);
});

test('unfit and refit from the locker keep every other magazine and a loaded railgun',()=>{
  const {pilot,order,rounds}=dock();
  order(1,'installRetrofit',{optionId:'gun'});order(2,'buyOutfit',{outfitId:'railgun',mountId:'retrofit-port'});
  order(3,'rearm',{quantity:20,mountId:'retrofit-port'});
  const loaded=rounds('retrofit-port');
  const item=pilot.account.items.find(entry=>entry.outfitId==='railgun');
  order(4,'storeItem',{itemId:item.id});
  assert.equal(rounds('flank'),30,'coilgun unchanged after unfit');
  order(5,'fitItem',{itemId:item.id,mountId:'retrofit-port'});
  assert.equal(rounds('flank'),30,'coilgun unchanged after refit');
  assert.equal(rounds('retrofit-port'),0,'a weapon returned from the locker is empty; rounds unloaded with it');
  assert.ok(loaded>0,'rearm loaded the railgun before it was unfitted');
});
