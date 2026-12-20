// Observes the bounded review helper's actual scope, not accepted pack semantics.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {reviewReferences} from '../validation/g1-fixture-review.mjs';

test('draft ammo IDs are checked while provenance IDs remain separate',async()=>{
  const schema=JSON.parse(await readFile(new URL('../../packages/content-schema/g1-records.v0.schema.json',import.meta.url)));
  assert.ok(schema.$defs.loadout.properties.ammo.items.properties.ammoId);
  assert.ok(schema.$defs.provenance.properties.sourceRecordIds);
  const loadout={id:'loadout.test.example',ammo:[{ammoId:'ammo.test.missing',quantity:1}],provenance:{sourceRecordIds:['source.test.missing']}};
  // A match still does not validate ammo kind or this synthetic document.
  assert.deepEqual(reviewReferences([loadout]),['ammo.test.missing']);
  assert.deepEqual(reviewReferences([loadout,{id:'ammo.test.missing'}]),[]);
});

test('matching weapon ID alone does not validate target kind or local mounts',()=>{
  const outfit={id:'outfit.test.example',weaponId:'weapon.test.example',mountId:'missing_local_mount'};
  const wrongKind={id:'weapon.test.example',kind:'faction'};
  assert.deepEqual(reviewReferences([outfit,wrongKind]),[]);
});
