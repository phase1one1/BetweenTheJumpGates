import { test } from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import { reviewReferences } from './g1-fixture-review.mjs';
test('review reports unresolved references without declaring pack acceptance', () => {
  const docs = [{ id: 'ship.test.hull', assetId: 'asset.test.hull', acquisition: { licenseIds: ['license.test.pilot'] } }];
  assert.deepEqual(reviewReferences(docs), ['asset.test.hull', 'license.test.pilot']);
  assert.deepEqual(reviewReferences([...docs, { id: 'asset.test.hull' }, { id: 'license.test.pilot' }]), []);
});
test('review rejects invalid and duplicate identities and malformed recognized references', () => {
  assert.throws(() => reviewReferences([{ id: 'invalid' }]));
  assert.throws(() => reviewReferences([{ id: 'ship.test.hull' }, { id: 'ship.test.hull' }]));
  assert.throws(() => reviewReferences([{ id: 'ship.test.hull', factionId: 'not-valid' }]));
});
test('candidate weapon reference remains unresolved until its own record exists',()=>{
  const outfit={id:'outfit.test.pulse',weaponId:'weapon.test.pulse'};
  assert.deepEqual(reviewReferences([outfit]),['weapon.test.pulse']);
  assert.deepEqual(reviewReferences([outfit,{id:'weapon.test.other'}]),['weapon.test.pulse']);
  assert.deepEqual(reviewReferences([outfit,{id:'weapon.test.pulse'}]),[]);
  assert.throws(()=>reviewReferences([{...outfit,weaponId:'bad'}]));
});
test('loadout and weapon ammo IDs require matching global records',()=>{
  const loadout={id:'loadout.test.example',ammo:[{ammoId:'ammo.test.round',quantity:1}],installed:[{slotId:'utility_a',outfitId:'outfit.test.scanner'},{mountId:'nose_a',outfitId:'outfit.test.gun'}]};
  const weapon={id:'weapon.test.gun',ammo:{ammoId:'ammo.test.round',roundsPerShot:1}};
  const outfits=[{id:'outfit.test.scanner'},{id:'outfit.test.gun'}];
  assert.deepEqual(reviewReferences([loadout,weapon,...outfits]),['ammo.test.round']);
  assert.deepEqual(reviewReferences([loadout,weapon,...outfits,{id:'ammo.test.other'}]),['ammo.test.round']);
  assert.deepEqual(reviewReferences([loadout,weapon,...outfits,{id:'ammo.test.round'}]),[]);
  const bad=structuredClone(loadout);bad.ammo[0].ammoId='not-an-id';assert.throws(()=>reviewReferences([bad]));
});
test('actual pulse draft reports its missing weapon candidate before that record is included',async()=>{
  const a=JSON.parse(await readFile(new URL('../../content/fixtures/g1-candidates/records.draft.json',import.meta.url)));
  const b=JSON.parse(await readFile(new URL('../../content/fixtures/g1-candidates/transitive-records.draft.json',import.meta.url)));
  const pulse=a.records.find(r=>r.id==='outfit.human.light_pulse_cannon');
  const visual=b.records.find(r=>r.id===pulse.assetId),weapon=b.records.find(r=>r.id===pulse.weaponId);
  assert.ok(visual && weapon);
  assert.deepEqual(reviewReferences([pulse,visual]),[pulse.weaponId]);
  assert.deepEqual(reviewReferences([pulse,visual,weapon]),[]);
});
