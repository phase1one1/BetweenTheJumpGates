// Evidence for a necessary field-coverage rule, not a production extractor.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const loadout=JSON.parse(await readFile(new URL('../../content/fixtures/g1/loadout.meridian.json',import.meta.url),'utf8'));
// Assumes a validated loadout and produces path/value pairs without resolving IDs.
function relevantFields(r){return [['/hullId',r.hullId],...r.installed.map((x,i)=>[`/installed/${i}/outfitId`,x.outfitId]),...r.ammo.map((x,i)=>[`/ammo/${i}/ammoId`,x.ammoId])];}
test('actual example requires hull and every installed outfit',()=>{
  assert.deepEqual(relevantFields(loadout),[['/hullId','ship.human.meridian_light_freighter'],['/installed/0/outfitId','outfit.human.fusion_reactor_mk1'],['/installed/1/outfitId','outfit.human.drive_mk1'],['/installed/2/outfitId','outfit.human.cargo_scanner'],['/installed/3/outfitId','outfit.human.light_pulse_cannon']]);
});
test('array indices and multiplicity survive repeated IDs and ammo entries',()=>{
  const r=structuredClone(loadout);r.installed.push({...r.installed[0]});r.ammo=[{ammoId:'ammo.kinetic.light_round',quantity:1},{ammoId:'ammo.kinetic.light_round',quantity:2}];
  const pairs=relevantFields(r);assert.deepEqual(pairs.slice(-3),[['/installed/4/outfitId',r.installed[0].outfitId],['/ammo/0/ammoId','ammo.kinetic.light_round'],['/ammo/1/ammoId','ammo.kinetic.light_round']]);
});
test('removing one occurrence, changing its path, or adding a fabricated edge is detectable',()=>{
  const expected=relevantFields(loadout);
  assert.notDeepEqual(expected,expected.slice(0,-1));
  const changed=structuredClone(expected);changed[1][0]='/installed/1/outfitId';assert.notDeepEqual(expected,changed);
  assert.notDeepEqual(expected,[...expected,['/invented','outfit.fixture.fake']]);
});
