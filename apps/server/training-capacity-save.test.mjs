import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegion} from '../../packages/sim/regional.mjs';
import {changeTrainingAllocation} from '../../packages/sim/pilot-training-account.mjs';
import {grantChapterReset} from '../../packages/sim/pilot-training-resets.mjs';
import {describeLoadout,resolvePilotLoadout} from '../../packages/sim/flight-content.mjs';
import {marketHolds} from '../../packages/sim/market-cargo.mjs';
import {serviceOrder} from '../../packages/sim/port-services.mjs';
import {freshWorldSnapshot,openMemoryPilotCampaign,saveSeatKey} from './sortie-save.mjs';

test('version 7 restores trained capacity on the right seat without changing stock ships',()=>{
  const key=saveSeatKey('83'.repeat(32)),second=saveSeatKey('84'.repeat(32));
  const id='meridian-courier',region=createRegion();
  const save=openMemoryPilotCampaign('skill-hold',freshWorldSnapshot(),()=>{});
  let snapshot;
  try{
    save.restore(region);
    assert.ok(save.join(region,'one',key,'First',id));
    const pilot=region.get('epsilon').pilots.get('one');
    pilot.account.training={xp:1800,revision:0,ranks:{},cooldowns:{}};
    for(const skillId of ['cargo-1','mass-1'])for(let i=0;i<5;i++){
      const allocation=changeTrainingAllocation(pilot,{revision:pilot.account.training.revision,action:'train',skillId});
      assert.ok(allocation.ok,allocation.reason);
    }
    grantChapterReset(pilot.account,3);
    pilot.account.crates=pilot.cargoCapacity;
    snapshot=structuredClone(save.snapshot(region));
    assert.equal(snapshot.version,7);
  }finally{save.close();}
  const restored=createRegion(),reopened=openMemoryPilotCampaign('skill-hold',snapshot,()=>{});
  try{
    reopened.restore(restored);
    assert.ok(reopened.join(restored,'new',key,'First',id));
    assert.ok(reopened.join(restored,'second',second,'Second',id));
    const pilots=restored.get('epsilon').pilots,p=pilots.get('new'),stock=describeLoadout(id);
    assert.equal(p.cargoCapacity,18);
    assert.equal(p.account.crates,p.cargoCapacity);
    assert.equal(resolvePilotLoadout(p).hull.outfitMassKg,2255);
    assert.equal(pilots.get('second').cargoCapacity,stock.hull.cargoCrates);
    assert.equal(resolvePilotLoadout(pilots.get('second')).hull.outfitMassKg,2050);
    assert.match(changeTrainingAllocation(p,{revision:10,action:'reset'}).reason,/hold unit/);
    assert.equal(p.account.crates,18);
    assert.equal(p.account.training.revision,10);
    assert.equal(p.account.training.resets,1);
  }finally{reopened.close();}
});

test('version 7 restores a loaded hired hold from its original capacity and the captain’s ranks',()=>{
  const key=saveSeatKey('86'.repeat(32)),region=createRegion();
  const save=openMemoryPilotCampaign('escort-stowage',freshWorldSnapshot(),()=>{});
  let snapshot;
  try{
    save.restore(region);
    assert.ok(save.join(region,'one',key,'First','meridian-courier'));
    const world=region.get('epsilon'),pilot=world.pilots.get('one');
    Object.assign(pilot,{docked:true,portId:'station'});
    Object.assign(pilot.account,{credits:5000,training:{xp:1800,revision:0,ranks:{},cooldowns:{}}});
    serviceOrder(pilot,{id:1,action:'hireHull',hullId:'frontier'},world);
    for(let revision=0;revision<5;revision++)assert.ok(changeTrainingAllocation(pilot,{revision,action:'train',skillId:'cargo-1'}).ok);
    grantChapterReset(pilot.account,3);
    const hire=pilot.account.hires[0];
    hire.crates=marketHolds(pilot)[1].free;
    assert.ok(hire.crates>hire.capacity);
    snapshot=structuredClone(save.snapshot(region));
    assert.equal(snapshot.version,7);
  }finally{save.close();}
  const next=createRegion(),again=openMemoryPilotCampaign('escort-stowage',snapshot,()=>{});
  try{
    again.restore(next);
    assert.ok(again.join(next,'new',key,'First','meridian-courier'));
    const pilot=next.get('epsilon').pilots.get('new'),hire=pilot.account.hires[0];
    assert.equal(hire.capacity,describeLoadout(hire.loadoutId).hull.cargoCrates);
    assert.equal(hire.crates,describeLoadout(hire.loadoutId,pilot.account.training.ranks).hull.cargoCrates);
    assert.equal(marketHolds(pilot)[1].free,0);
    assert.match(changeTrainingAllocation(pilot,{revision:5,action:'reset'}).reason,/hold unit/);
    assert.equal(pilot.account.training.revision,5);
    assert.equal(pilot.account.training.resets,1);
  }finally{again.close();}
});

test('a fit over stock mass survives a saved seat reload only with Load Distribution',()=>{
  const key=saveSeatKey('85'.repeat(32)),id='mage-mirage~heavyLauncher~courierScreen';
  const region=createRegion(),save=openMemoryPilotCampaign('skill-mass',freshWorldSnapshot(),()=>{});
  let snapshot;
  try{
    save.restore(region);
    assert.ok(save.join(region,'one',key,'First','mage-mirage'));
    const pilot=region.get('epsilon').pilots.get('one');
    pilot.account.training={xp:1800,revision:1,ranks:{'mass-1':5},cooldowns:{}};
    grantChapterReset(pilot.account,3);
    pilot.loadoutId=id;
    assert.ok(resolvePilotLoadout(pilot).massKg>describeLoadout('mage-mirage').hull.outfitMassKg);
    assert.equal(describeLoadout(id),undefined);
    snapshot=structuredClone(save.snapshot(region));
  }finally{save.close();}
  const restored=createRegion(),reopened=openMemoryPilotCampaign('skill-mass',snapshot,()=>{});
  try{
    reopened.restore(restored);
    assert.ok(reopened.join(restored,'new',key,'First','mage-mirage'));
    const pilot=restored.get('epsilon').pilots.get('new');
    assert.equal(pilot.loadoutId,id);
    assert.equal(resolvePilotLoadout(pilot).id,id);
    assert.match(changeTrainingAllocation(pilot,{revision:1,action:'reset'}).reason,/kg/);
    assert.equal(pilot.account.training.resets,1);
  }finally{reopened.close();}
});
