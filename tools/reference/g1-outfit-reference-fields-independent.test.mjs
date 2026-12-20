import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
import {g1OutfitReferenceFields as extract} from '../../packages/content-schema/g1-outfit-reference-fields.mjs';
const root=new URL('../../',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,root),'utf8'));
const ajv=new Ajv2020({strict:true});ajv.addSchema(await read('packages/content-schema/content-id.v1.schema.json'));
const validate=ajv.compile(await read('packages/content-schema/g1-outfit-candidate.v0.schema.json'));
const records=(await read('content/fixtures/g1-candidates/records.draft.json')).records;
const gun=records.find(r=>r.kind==='fixed_weapon'),scanner=records.find(r=>r.kind==='utility');
test('identical target strings retain two path and proposed category occurrences',()=>{
  const modified={...gun,assetId:'asset.fixture.shared',weaponId:'asset.fixture.shared'};
  assert.equal(validate(modified),true,JSON.stringify(validate.errors));
  assert.deepEqual(extract(modified),[{path:'/assetId',id:'asset.fixture.shared',category:'asset'},{path:'/weaponId',id:'asset.fixture.shared',category:'weapon'}]);
});
test('helper cannot replace schema validation or establish target category',()=>{
  const invalid={kind:'fixed_weapon',assetId:'asset.fixture.one'};
  assert.equal(validate(invalid),false);assert.equal(extract(invalid)[1].id,undefined);
  assert.equal(validate({...scanner,assetId:'weapon.fixture.one'}),true);
  assert.deepEqual(extract({...scanner,assetId:'weapon.fixture.one'}),[{path:'/assetId',id:'weapon.fixture.one',category:'asset'}]);
});
test('output captures values for validated ordinary source, not a binding to later changes',()=>{
  const copy=structuredClone(gun);assert.equal(validate(copy),true);const refs=extract(copy);
  copy.assetId='asset.fixture.changed';assert.notEqual(refs[0].id,copy.assetId);
  assert.throws(()=>extract({...gun,kind:'future_kind'}),/Unsupported/);
});
