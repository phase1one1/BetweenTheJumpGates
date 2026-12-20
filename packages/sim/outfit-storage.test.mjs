import assert from 'node:assert/strict';
import {test} from 'node:test';
import {describeLoadout} from './flight-content.mjs';
import {itemMass,storageStatus,canStore,storageChangeAllowed} from './outfit-storage.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
const pilot=()=>{const world=createRegion().get('epsilon');addPilot(world,'storage','Storage');return world.pilots.get('storage');};
test('salvage locker counts loose mass once, separately from fitted and parked equipment',()=>{
  const p=pilot(),fit=describeLoadout(p.loadoutId);
  const item={id:'spare',template:'hardware',outfitId:'courierScreen'};
  p.account.items=[item,{...item,id:'fitted'},{...item,id:'parked'},{id:'license',category:'certificate'},{id:'aux',template:'focus'}];
  p.account.hardwareMounts={shield:{itemId:'fitted'}};
  p.account.parkedShips=[{hardwareMounts:{shield:{itemId:'parked'}}}];
  assert.equal(storageStatus(p).usedKg,itemMass(item)+12);
  assert.equal(storageStatus(p).fittedKg,fit.massKg);
  assert.equal(storageStatus(p).fittingCapacityKg,fit.hull.outfitMassKg);
});
test('full mass rejects additions and preserves legacy overload while allowing removal',()=>{
  const p=pilot();p.account.items=[{id:'huge',template:'legacy',massKg:20000}];
  assert.equal(canStore(p,{id:'new',massKg:1}),false);
  assert.ok(storageStatus(p).overKg>0);
  assert.ok(storageChangeAllowed(p,{...p.account,items:[]}));
  assert.ok(!storageChangeAllowed(p,{...p.account,items:[...p.account.items,{id:'new',massKg:1}]}));
});
test('outfit acceptance uses mass independent of item volume',()=>{
  const p=pilot();
  assert.ok(canStore(p,{id:'thin',massKg:1,volumeM3:999999}));
  const spare=storageStatus(p).remainingKg;
  assert.ok(!canStore(p,{id:'heavy',massKg:spare+1,volumeM3:0}));
});
