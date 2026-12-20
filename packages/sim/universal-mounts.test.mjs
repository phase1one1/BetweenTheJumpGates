import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld,setInput,tick} from './flight.mjs';
import {createDrone,fireMount,launchLaneMissile} from './flight-combat.mjs';
import {describeLoadout,flightLoadouts,outfitStock,replacementFit,replacementPreview,weapons} from './flight-content.mjs';
import {activeSecondaryId,cycleSecondary,secondaryManual} from './secondary-select.mjs';
import {mountControl} from './mount-controls.mjs';
import {leadWeapon} from '../../apps/client/lead-weapon.mjs';
import {pinReferencePointDefense} from './point-defense-reference.mjs';
pinReferencePointDefense(); // engine bookkeeping test: certain hits and the previous lock and cycle times (owner 2026-11-29)

// Owner decision 2026-11-27: every weapon mount takes every weapon; the weapon's own kind picks the trigger.
const meridian=describeLoadout('meridian-courier');

test('every Dealer weapon is accepted by every Meridian weapon mount and by the retrofit mount; only mass can refuse',()=>{
  const dealer=outfitStock.filter(item=>item.weapon);
  for(const id of [meridian.id,'meridian-courier@retrofit-port=primary-gun:frame-primary','meridian-courier@retrofit-port=gun:frame','meridian-courier@retrofit-port=rack:frame-rack']){
    const fit=describeLoadout(id);
    const mounts=fit.hull.mounts.filter(m=>Array.isArray(m.offset));
    assert.equal(mounts.length,id===meridian.id?2:3,id);
    for(const mount of mounts)for(const weapon of dealer){
      const preview=replacementPreview(fit,weapon.id,true,mount.id);
      const refusals=preview.limits??[];
      assert.ok(preview.fit||preview.installed||(refusals.length&&refusals.every(r=>/^Mass exceeds capacity/.test(r))),id+' '+mount.id+' '+weapon.id+' '+refusals);
      if(preview.fit)assert.equal(preview.fit.installed.find(i=>i.mountId===mount.id).id,weapon.id);
    }
  }
});

test('a railgun on the former primary mount fires on the secondary trigger, beside a laser on a former secondary mount',()=>{
  const railChin=replacementFit(describeLoadout('meridian-courier@retrofit-port=gun:frame'),'railgun','chin');
  assert.ok(railChin);
  const mixed=replacementFit(replacementFit(railChin,'laserHead','flank'),'laserHead','retrofit-port');
  assert.ok(mixed,'a railgun, and two lasers, fit the two Meridian mounts and its retrofit position');
  assert.equal(describeLoadout(mixed.id).id,mixed.id,'the fit id round-trips');
  assert.deepEqual(mixed.weaponGroups.secondary.map(w=>[w.mountId,w.id]),[['chin','tungstenRail']]);
  assert.deepEqual(mixed.weaponGroups.primary.map(w=>w.mountId),['flank','retrofit-port']);
  const world=createWorld('new_harbor');
  addPilot(world,'one','One',mixed.id);
  const pilot=world.pilots.get('one');Object.assign(pilot,{x:6000,y:500,z:1000});
  // Primary trigger: only the two lasers fire.
  fireMount(world,pilot,'primary',1/30);
  // The retrofit position only fires a hardware-bound weapon (covered in apps/server/hardpoint-retrofit.test.mjs).
  assert.deepEqual(world.shots.map(s=>s.mountId).sort(),['flank']);
  world.shots.length=0;
  // Secondary trigger: hold to wind the rail on its own mount.
  const dt=1/30;
  for(let i=0;i<60;i++){setInput(world,pilot.id,{kinetic:true,seq:pilot.seq+1});tick(world,dt);}
  setInput(world,pilot.id,{kinetic:false,seq:pilot.seq+1});tick(world,dt);
  assert.ok(world.shots.some(s=>s.mountId==='chin'&&s.weaponId==='tungstenRail'),'the railgun fired from the chin mount');
  // The lead pip still finds the projectile weapon whichever trigger it is on.
  assert.equal(leadWeapon(mixed,pilot)?.id,'tungstenRail');
});

test('mixed secondaries on former primary and secondary mounts cycle with the existing type selector',()=>{
  const fit=replacementFit(meridian,'railgun','chin');
  assert.ok(fit);
  const kinds=secondaryManual(fit).map(w=>w.mountId);
  assert.deepEqual(kinds,['chin','flank'],'the railgun on the chin and the coilgun on the flank are two secondary types');
  const world=createWorld('new_harbor');addPilot(world,'one','One',fit.id);
  const pilot=world.pilots.get('one');
  const seen=new Set([activeSecondaryId(pilot,fit)]);
  for(let i=0;i<4;i++){cycleSecondary(pilot,fit);seen.add(activeSecondaryId(pilot,fit));}
  assert.ok(seen.size>=2,'cycling hands the secondary trigger over between types');
});

test('point defence on a former primary mount still fires automatically at an incoming missile',()=>{
  const fit=replacementFit(meridian,'defenseLaser','chin');
  assert.ok(fit);
  assert.ok(fit.weaponGroups.secondary.some(w=>w.mountId==='chin'&&weapons[w.id].pointDefense));
  assert.equal(fit.weaponGroups.primary.length,0);
  const world=createWorld('epsilon');addPilot(world,'pilot','Pilot',fit.id);
  const pilot=world.pilots.get('pilot');
  Object.assign(pilot,{docked:false,x:4500,y:0,z:4500,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0});
  world.targets=[createDrone('target','Target',4500,0,4680,200,15)];
  assert.ok(launchLaneMissile(world,{id:'raider',x:4500,y:0,z:4300},pilot));
  const missile=world.shots.at(-1);
  let pdShots=0;
  for(let i=1;i<=90&&world.shots.includes(missile);i++){
    setInput(world,pilot.id,{seq:i});tick(world,1/30);
    pdShots+=world.shots.filter(s=>s.ownerId===pilot.id&&weapons[s.weaponId]?.pointDefense&&s.birthTick===world.tick).length;
  }
  assert.ok(!world.shots.includes(missile),'the missile was intercepted with no trigger held');
  assert.ok(pdShots>0,'the chin point-defence laser fired by itself');
  assert.ok(mountControl(pilot,fit,fit.weaponGroups.secondary.find(w=>w.mountId==='chin')));
});

test('every loadout in the catalog still validates and keeps a head mount for each trigger name',()=>{
  for(const fit of flightLoadouts){
    assert.ok(describeLoadout(fit.id),fit.id);
    for(const w of [...fit.weaponGroups.primary,...fit.weaponGroups.secondary])
      assert.ok(fit.hull.mounts.some(m=>m.id===w.mountId&&Array.isArray(m.offset)),fit.id+' '+w.mountId);
  }
});
