// Independent coverage limitation: fixed record IDs do not freeze record edges.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
import {g1LoadoutReferenceFields as extract} from '../../packages/content-schema/g1-loadout-reference-fields.mjs';
const root=new URL('../../',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,root),'utf8'));
const ajv=new Ajv2020({strict:true});ajv.addSchema(await read('packages/content-schema/content-id.v1.schema.json'));
const validate=ajv.compile(await read('packages/content-schema/g1-records.v0.schema.json'));
const original=await read('content/fixtures/g1/loadout.meridian.json');
test('schema-valid loadout can omit scanner assignment without changing source ID',()=>{
  const r={...structuredClone(original),recordType:'loadout',schemaVersion:0,contentVersion:'fixture.0',provenance:{tier:'inspired',note:'Synthetic review',sourceRecordIds:[]}};
  assert.equal(validate(r),true,JSON.stringify(validate.errors));const before=extract(r);
  r.installed=r.installed.filter(x=>x.outfitId!=='outfit.human.cargo_scanner');
  assert.equal(validate(r),true,JSON.stringify(validate.errors));const after=extract(r);
  assert.equal(r.id,original.id);assert.equal(after.length,before.length-1);
  assert.equal(after.some(x=>x.id==='outfit.human.cargo_scanner'),false);
});
