import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld} from './flight.mjs';
import {describeLoadout,flightLoadouts,replacementFit,replacementPreview} from './flight-content.mjs';
import {portById,rearmQuote,serviceOrder} from './port-services.mjs';
import {launchFrame} from './flight-combat.mjs';

test('factory and legacy save IDs retain their guns; empty hardpoints vary by hull and class',()=>{
  const old=describeLoadout('meridian-courier~precisionEmitter~compactScreen');
  assert.equal(old.primary.id,'threadBurst');
  assert.equal(old.weaponGroups.primary.length,1);
  for(const fit of flightLoadouts){
    assert.equal(fit.weaponGroups.primary[0],fit.primary);
    assert.equal(fit.weaponGroups.secondary[0],fit.secondary);
    assert.ok(fit.hull.shipClass);
    assert.equal(new Set(fit.hull.mounts.map(m=>m.id)).size,fit.hull.mounts.length);
  }
  const groups=id=>describeLoadout(id).hull.mounts.filter(m=>m.group).map(m=>m.group);
  assert.deepEqual(groups('meridian-courier'),['primary','secondary']);
  assert.deepEqual(groups('nial-retrofit'),['primary','secondary','primary','secondary']);
});

// Weapon mounts per hull (owner 2026-11-27: larger hulls carry more; every mount takes every weapon).
// Stock mounts only: each hull's original design (owner 2026-11-28). Extra mounts are paid retrofit positions.
const mountTable={meridian:2,swift:2,flyer:2,lantern:3,kestrel:3,sentri:3,aurora:3,frazi:3,'vorlon-fighter':3,'shadow-fighter':3,
  sky_serpent:4,nial:4,technomage:2,frontier:3,gantry:4,'sun-hawk':7,'white-star':7,caravan:8};
test('every hull has its table count of weapon mounts, and each head or extra mount accepts every Dealer weapon',()=>{
  const seen=new Set();
  for(const fit of flightLoadouts){
    if(seen.has(fit.hullId))continue;seen.add(fit.hullId);
    const weaponMounts=fit.hull.mounts.filter(m=>Array.isArray(m.offset));
    if(!fit.fleetFit)assert.equal(weaponMounts.length,mountTable[fit.hullId],fit.hullId);
    for(const m of weaponMounts)assert.ok(m.offset.every(Number.isFinite),fit.hullId+'/'+m.id);
    // Added mounts are not on top of each other (the Nial's authored pairs share a muzzle and are left as surveyed).
    const keys=weaponMounts.map(m=>m.offset.join(','));
    if(fit.hullId!=='nial')assert.equal(new Set(keys).size,keys.length,fit.hullId+' overlapping mounts');
  }
  assert.ok(Object.keys(mountTable).every(id=>seen.has(id)));
});

test('Sky Serpent factory and optional guns launch from the open frame rather than the removed wings',()=>{
  const base=describeLoadout('sky_serpent-retrofit');
  const mounts=Object.fromEntries(base.hull.mounts.filter(m=>m.offset).map(m=>[m.id,m.offset]));
  // Visible rail mouth centers and the transverse pilot cell's upper/lower rim.
  assert.deepEqual(mounts.keel,[-4.75,0,6.6]);
  assert.deepEqual(mounts.rack,[4.75,0,6.6]);
  assert.deepEqual(mounts['wing-gun'],[0,.8,1.7]);
  assert.deepEqual(mounts['ventral-gun'],[0,-.7,1.7]);
  const upgraded=replacementFit(base,'laserHead','wing-gun');
  assert.ok(upgraded);
  assert.deepEqual(describeLoadout(upgraded.id).weaponGroups.primary.find(w=>w.mountId==='wing-gun').offset,[0,.8,1.7]);
  const pose={x:10,y:20,z:30,yaw:Math.PI/2,pitch:0,roll:Math.PI/2};
  const origin=launchFrame(pose,base.primary.offset);
  assert.ok(Math.abs(origin.x-16.6)<1e-8);
  assert.ok(Math.abs(origin.y-24.75)<1e-8);
  assert.ok(Math.abs(origin.z-30)<1e-8);
});

test('multiple independently sized hardpoints round-trip into a canonical, hull-specific fit',()=>{
  const base=describeLoadout('gantry-standard');
  const a=replacementFit(base,'laserHead','dorsal-gun');
  const b=replacementFit(base,'defenseLaser','port-gun');
  const ab=replacementFit(a,'defenseLaser','port-gun'),ba=replacementFit(b,'laserHead','dorsal-gun');
  assert.equal(ab.id,ba.id);
  assert.deepEqual(describeLoadout(ab.id).weaponGroups.primary.map(w=>w.mountId),['chin','dorsal-gun']);
  assert.deepEqual(ab.weaponGroups.secondary.map(w=>w.mountId),['flank','port-gun']);
  assert.deepEqual(replacementFit(ab,'pulseHead','chin').weaponGroups.secondary,ab.weaponGroups.secondary);
  // Universal weapon mounts (owner 2026-11-27): a point-defence laser fits the former primary mount and keeps its own trigger.
  const mixed=replacementFit(ab,'defenseLaser','chin');
  assert.deepEqual(mixed.weaponGroups.secondary.map(w=>w.mountId),['chin','flank','port-gun']);
  assert.deepEqual(mixed.weaponGroups.primary.map(w=>w.mountId),['dorsal-gun']);
  assert.equal(describeLoadout(mixed.id).id,mixed.id);
  // No mount size limit any more: the size 2 lance fits the size 1 dorsal mount.
  assert.doesNotMatch(replacementPreview(ab,'surveyLance',true,'dorsal-gun').limits.join(' '),/size/);
  assert.ok(describeLoadout('gantry-standard@port-gun=surveyLance'));
  for(const bad of ['gantry-standard@port-gun=defenseLaser,port-gun=defenseLaser',
    'gantry-standard@chin=laserHead','gantry-standard@port-gun=defenseLaser@bad','meridian-courier@port-gun=defenseLaser'])
    assert.equal(describeLoadout(bad),undefined,bad);
});

test('two identical gun instances are bought, rearmed, stored and refitted separately by socket',()=>{
  const world=createWorld('epsilon');
  world.testMode=true;
  addPilot(world,'one','One','gantry-standard');
  const pilot=world.pilots.get('one');
  Object.assign(pilot,{docked:true,portId:'station',ammo:4});
  let id=0;
  const order=(action,fields)=>serviceOrder(pilot,{action,id:++id,...fields},world);
  const base=pilot.loadoutId;
  order('buyOutfit',{outfitId:'defenseMinigun',mountId:'port-gun'});
  const second=pilot.account.hardwareMounts['port-gun'].itemId;
  assert.equal(pilot.ammo,4);
  assert.equal(pilot.mountAmmo['port-gun'],0);
  order('rearm',{mountId:'port-gun',quantity:3});
  assert.equal(pilot.mountAmmo['port-gun'],3);assert.equal(pilot.ammo,4);
  order('buyOutfit',{outfitId:'defenseMinigun',mountId:'flank'});
  const first=pilot.account.hardwareMounts.flank.itemId;
  assert.notEqual(first,second);
  assert.equal(pilot.mountAmmo['port-gun'],3);assert.equal(pilot.ammo,0);
  order('rearm',{mountId:'flank',quantity:2});
  assert.equal(pilot.ammo,2);
  assert.equal(rearmQuote(pilot,portById.get('station').services.hangar,1,'chin'),undefined);
  order('storeItem',{itemId:second});
  assert.equal(describeLoadout(pilot.loadoutId).secondary.id,'minigunPointDefense');
  assert.equal(describeLoadout(pilot.loadoutId).weaponGroups.secondary.length,1);
  assert.equal(pilot.ammo,2);
  order('fitItem',{itemId:second,mountId:'port-gun'});
  assert.equal(pilot.account.hardwareMounts['port-gun'].itemId,second);
  assert.equal(pilot.mountAmmo['port-gun'],0);
  order('storeItem',{itemId:first});
  order('storeItem',{itemId:second});
  // Unfit leaves flank empty; the factory gun it displaced is a locker item that fits back and restores the stock fit.
  assert.equal(describeLoadout(pilot.loadoutId).secondary,undefined);
  const factory=pilot.account.items.find(i=>i.factoryIssue);
  assert.equal(factory.outfitId,describeLoadout(base).installed.find(i=>i.mountId==='flank').id);
  order('fitItem',{itemId:factory.id,mountId:'flank'});
  assert.equal(pilot.loadoutId,base);
});
