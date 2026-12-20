// The beacon launcher fits the scanner slot (owner 2026-12-05): no nav mount, the launcher replaces the scanner, beacons are ammunition.
// Real content and real entry points: the port's service orders, the real fit ids and the real hyperspace beacon launch.
import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld} from '../../packages/sim/flight.mjs';
import {ammunition,describeLoadout,flightLoadouts,getFittingOutfit,resolvePilotLoadout,retireNavMountId} from '../../packages/sim/flight-content.mjs';
import {serviceOrder} from '../../packages/sim/port-services.mjs';
import {beaconKit,beaconAmmoId,launchBeacon} from '../../packages/sim/hyperspace-beacons.mjs';
import {systemSlots,trailingSystemSlots} from '../../packages/sim/systems-stock.mjs';
import {retireNavLauncherMount} from './sortie-save.mjs';

function setup(){
  const world=createWorld('epsilon');world.testMode=false;world.targets=[];
  addPilot(world,'c','Captain','meridian-courier');
  const pilot=world.pilots.get('c');Object.assign(pilot,{docked:true,portId:'station'});pilot.account.credits=5000;
  let id=0;
  const order=(action,fields={})=>serviceOrder(pilot,{id:++id,action,...fields,expectedShipId:pilot.account.activeShipId,
    expectedShipGeneration:pilot.account.activeShipGeneration,expectedRevision:pilot.account.activeRetrofit?.revision??0},world);
  return {world,pilot,order};
}
const at=(pilot,mount)=>resolvePilotLoadout(pilot).installed.find(item=>item.mountId===mount);

test('no hull has a nav launcher mount any more; the launcher is a scanner-slot outfit', () => {
  assert.deepEqual([...trailingSystemSlots],['hold','adapter','aux-reactor']);
  assert.ok(systemSlots.includes('scanner'));
  for(const fit of flightLoadouts)assert.equal(fit.hull.mounts.some(mount=>mount.id==='nav'||mount.socket==='nav'),false,fit.id);
  const launcher=getFittingOutfit('navBeaconLauncher');
  assert.equal(launcher.socket,'scanner');assert.equal(launcher.category,'scanner');assert.equal(launcher.navBeacons,true);
  assert.equal(launcher.scanHops,undefined,'it is not a scanner');
});

test('fitting the launcher replaces the scanner, and beacons are bought as ammunition', () => {
  const {pilot,order}=setup();
  order('buyOutfit',{outfitId:'gateScanner'});
  assert.equal(at(pilot,'scanner').id,'gateScanner');
  assert.equal(resolvePilotLoadout(pilot).scanHops,1);
  assert.equal(beaconKit(pilot).launcher,false);
  order('buyOutfit',{outfitId:'navBeaconLauncher'});
  assert.equal(at(pilot,'scanner').id,'navBeaconLauncher','the launcher took the scanner slot');
  assert.equal(at(pilot,'nav'),undefined);
  assert.equal(resolvePilotLoadout(pilot).scanHops,0,'the scanner function is lost while the launcher is fitted');
  assert.equal(pilot.account.items.some(item=>item.outfitId==='gateScanner'),true,'the scanner is in the locker');
  assert.equal(beaconKit(pilot).launcher,true);
  const before=pilot.account.credits;
  order('buyBeacons',{quantity:5});
  assert.equal(pilot.account.ammoReserve[beaconAmmoId],5);
  assert.equal(before-pilot.account.credits,5*ammunition[beaconAmmoId].price,'five beacons at the catalog price');
  assert.equal(beaconKit(pilot).carried,5);
  order('buyBeacons',{quantity:1});
  assert.equal(pilot.account.ammoReserve[beaconAmmoId],5,'the rack is full');
  // The launch reads the launcher from the scanner slot.
  const instance={};
  pilot.hyper={state:'lane',slot:0,u:0,v:0,s:0,carry:0};
  assert.ok(launchBeacon(instance,pilot),'a beacon is dropped');
  assert.equal(pilot.account.ammoReserve[beaconAmmoId],4);
});

test('a ship without the launcher cannot buy or drop beacons', () => {
  const {pilot,order}=setup();
  order('buyBeacons',{quantity:1});
  assert.equal(pilot.account.ammoReserve?.[beaconAmmoId]??0,0);
  assert.equal(beaconKit(pilot).launcher,false);
});

// What a pilot already in the wild saved: the launcher in a 13th trailing part of the fit id, bound to the retired 'nav' mount.
function legacyOf(newId,scanner=''){
  const parts=newId.split('~'),scannerAt=4+systemSlots.indexOf('scanner'),launcher=parts[scannerAt];
  parts[scannerAt]=scanner;
  while(parts.length<4+systemSlots.length+2)parts.push('');
  parts.push(launcher);
  return parts.join('~');
}

test('save migration: an old nav-mount launcher moves into an empty scanner slot, or to the locker, and keeps its beacons', () => {
  const {pilot,order}=setup();
  order('buyOutfit',{outfitId:'navBeaconLauncher'});
  const fitted=pilot.loadoutId,binding=pilot.account.hardwareMounts.scanner;
  const old=legacyOf(fitted);
  assert.equal(describeLoadout(old),undefined,'the old id no longer resolves by itself');
  assert.equal(retireNavMountId(old).loadoutId,fitted);
  const seat={loadoutId:old,account:{ammoReserve:{navBeacon:4},hardwareMounts:{nav:{...binding,mount:'nav'}},
    parkedShips:[{id:'p1',loadoutId:old,hardwareMounts:{nav:{...binding,mount:'nav'}}}]}};
  retireNavLauncherMount(seat);
  assert.equal(seat.loadoutId,fitted);
  assert.equal(seat.account.hardwareMounts.nav,undefined);
  assert.equal(seat.account.hardwareMounts.scanner.itemId,binding.itemId);
  assert.equal(seat.account.parkedShips[0].loadoutId,fitted,'parked ships too');
  assert.equal(seat.account.parkedShips[0].hardwareMounts.scanner.itemId,binding.itemId);
  assert.equal(seat.account.ammoReserve.navBeacon,4,'beacons stay');
  const once=JSON.stringify(seat);
  retireNavLauncherMount(seat);
  assert.equal(JSON.stringify(seat),once,'a second pass changes nothing');
  // A scanner already fitted keeps the slot: the launcher goes to the locker.
  const second=setup();
  second.order('buyOutfit',{outfitId:'gateScanner'});
  const scannerFit=second.pilot.loadoutId,scannerBinding=second.pilot.account.hardwareMounts.scanner;
  const oldTwo=legacyOf(fitted.replace('navBeaconLauncher','gateScanner'),'gateScanner'),launcherItem='launcher-item';
  const taken={loadoutId:oldTwo,account:{hardwareMounts:{scanner:scannerBinding,nav:{itemId:launcherItem,mount:'nav'}},ammoReserve:{navBeacon:2}}};
  retireNavLauncherMount(taken);
  assert.equal(taken.loadoutId,scannerFit);
  assert.equal(taken.account.hardwareMounts.nav,undefined);
  assert.equal(taken.account.hardwareMounts.scanner.itemId,scannerBinding.itemId,'the scanner keeps its slot');
  assert.equal(taken.account.ammoReserve.navBeacon,2);
});

test('the beacon-scanner-slot corpus file (an old nav-mount save) migrates to a fitted scanner-slot launcher', async () => {
  const {readFileSync}=await import('node:fs');
  const saved=JSON.parse(readFileSync(new URL('../../packages/sim/fixtures/saves/beacon-scanner-slot-nav-launcher-old-mount.json',import.meta.url),'utf8'));
  const seat=Object.values(saved.seats)[0];
  assert.equal(describeLoadout(seat.loadoutId),undefined,'the stored id is the old shape');
  retireNavLauncherMount(seat);
  const fit=describeLoadout(seat.loadoutId);
  assert.ok(fit?.installed.some(item=>item.mountId==='scanner'&&item.id==='navBeaconLauncher'));
  assert.equal(seat.account.hardwareMounts.nav,undefined);
  assert.ok(seat.account.hardwareMounts.scanner.itemId);
  assert.equal(seat.account.ammoReserve.navBeacon,4);
  assert.equal(describeLoadout(seat.account.parkedShips[0].loadoutId)?.id,seat.loadoutId);
});
