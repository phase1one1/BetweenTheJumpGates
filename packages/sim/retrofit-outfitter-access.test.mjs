import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,addPilot} from './flight.mjs';
import {resolvePilotLoadout} from './flight-content.mjs';
import {portById,serviceOrder} from './port-services.mjs';

// The hangar is read from the port itself, and test mode forces an outfitter, so these cases run as a live
// purchase. The station hangar's outfitter field is set for each case and restored afterwards.
function withStationOutfitter(value,run){
  const hangar=portById.get('station').services.hangar;
  const had=Object.hasOwn(hangar,'outfitter'),original=hangar.outfitter;
  try{
    if(value===undefined)delete hangar.outfitter;else hangar.outfitter=value;
    run();
  }finally{
    if(had)hangar.outfitter=original;else delete hangar.outfitter;
  }
}
function dock(){
  const world=createWorld('epsilon');
  addPilot(world,'c','Captain','meridian-courier');
  const pilot=world.pilots.get('c');pilot.docked=true;pilot.portId='station';pilot.account.credits=1000;
  const order=(id,action,fields={})=>serviceOrder(pilot,{id,action,...fields,expectedShipId:pilot.account.activeShipId,
    expectedShipGeneration:pilot.account.activeShipGeneration,expectedRevision:pilot.account.activeRetrofit?.revision??0},world);
  return {pilot,order};
}

test('a docked pilot at a hangar with no outfitter field can install a retrofit frame',()=>{
  withStationOutfitter(undefined,()=>{
    const {pilot,order}=dock();
    order(1,'installRetrofit',{optionId:'gun'});
    assert.ok(pilot.account.activeRetrofit,'frame recorded on the active ship');
    assert.notEqual(pilot.account.receipt,'Dock at an outfitter to manage this retrofit.');
    assert.ok(resolvePilotLoadout(pilot),'fit still resolves after install');
  });
});

test('a hangar with outfitter:false still refuses retrofit work with the dock receipt',()=>{
  withStationOutfitter(false,()=>{
    const {pilot,order}=dock();
    order(1,'installRetrofit',{optionId:'gun'});
    assert.equal(pilot.account.activeRetrofit,undefined);
    assert.equal(pilot.account.receipt,'Dock at an outfitter to manage this retrofit.');
  });
});
