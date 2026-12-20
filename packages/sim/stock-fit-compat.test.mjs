import assert from 'node:assert/strict';
import test from 'node:test';
import {createWorld,addPilot} from './flight.mjs';
import {describeLoadout,replacementFit} from './flight-content.mjs';
import {rangerFitId} from './white-star.mjs';
import {sunHawkFitId} from './sun-hawk.mjs';

// Owner 2026-11-28: the Nial's stock fit has twin fusion cannons, the White Star a dorsal point-defence laser.
// Saves store only a loadout id, so owned ships must keep resolving, and a stored old fit must stay as fitted.
test('Nial stock fit has two emitters and no missile; an owned old missile fit still resolves and keeps its missile',()=>{
  const stock=describeLoadout('nial-retrofit');
  assert.deepEqual(stock.weaponGroups.primary.map(w=>w.mountId),['keel']);
  assert.deepEqual(stock.weaponGroups.secondary.map(w=>w.mountId),['rack']);
  assert.ok(!stock.weaponGroups.secondary.some(w=>w.ammo),'no guided missile in the stock fit');
  assert.equal(stock.weaponGroups.primary[0].id,stock.weaponGroups.secondary[0].id,'twin cannons of one kind');
  const old=replacementFit(stock,'missileRack','rack');
  assert.ok(old.weaponGroups.secondary[0].ammo,'the missile rack is back');
  assert.equal(describeLoadout(old.id),old,'the stored id of a missile fit resolves unchanged');
  const world=createWorld();
  addPilot(world,'owner','Owner',old.id);
  assert.equal(world.pilots.get('owner').loadoutId??old.id,old.id);
});

test('White Star and Sun-Hawk stock fits resolve; customised owned fits resolve',()=>{
  const ws=describeLoadout(rangerFitId);
  assert.ok(ws.weaponGroups.secondary.some(w=>w.pointDefense&&w.mountId==='dorsal-turret'));
  const custom=replacementFit(ws,'pulseHead','ventral-turret');
  assert.equal(describeLoadout(custom.id),custom);
  const bare=replacementFit(ws,'pulseHead','dorsal-turret');
  assert.ok(bare&&describeLoadout(bare.id)===bare,'an owner who swapped the dorsal turret keeps that swap');
  const sh=describeLoadout(sunHawkFitId);
  assert.ok(sh&&sh.weaponGroups.primary.length===3);
});
