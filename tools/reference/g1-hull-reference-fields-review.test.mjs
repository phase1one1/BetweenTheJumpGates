import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
import {g1HullReferenceFields as extract} from '../../packages/content-schema/g1-hull-reference-fields.mjs';
import {createReferenceRegistry} from '../../packages/content-schema/reference-registry.mjs';
const root=new URL('../../',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,root)));
const ajv=new Ajv2020({strict:true});ajv.addSchema(await read('packages/content-schema/content-id.v1.schema.json'));
const validate=ajv.compile(await read('packages/content-schema/g1-records.v0.schema.json'));
const original=await read('content/fixtures/g1/ship.meridian.json');
const adapt=()=>({...structuredClone(original),recordType:'hull',schemaVersion:0,contentVersion:'fixture.0',provenance:{tier:'inspired',note:'synthetic schema review',sourceRecordIds:[]}});
test('adapted real hull emits each global field and license path',()=>{
  const hull=adapt();assert.equal(validate(hull),true,JSON.stringify(validate.errors));
  assert.deepEqual(extract(hull),[
    {path:'/factionId',id:hull.factionId,category:'faction'},
    {path:'/assetId',id:hull.assetId,category:'asset'},
    {path:'/collisionId',id:hull.collisionId,category:'collision'},
    {path:'/defaultLoadoutId',id:hull.defaultLoadoutId,category:'loadout'},
    {path:'/acquisition/licenseIds/0',id:hull.acquisition.licenseIds[0],category:'license'},
  ]);
});
test('distinct field occurrences remain separate and local/provenance domains are not inferred',()=>{
  const hull=adapt();hull.collisionId=hull.assetId;hull.acquisition.licenseIds=[];
  hull.provenance={tier:'screen',note:'synthetic',sourceRecordIds:['source.test.reference']};
  assert.equal(validate(hull),true,JSON.stringify(validate.errors));
  const refs=extract(hull);assert.equal(refs.length,4);assert.equal(refs[1].id,refs[2].id);
  const registry=createReferenceRegistry([{id:hull.assetId,category:'asset'}],new Set(['asset','collision']));
  assert.equal(registry.resolve(refs[1].id,refs[1].category).ok,true);
  assert.equal(registry.resolve(refs[2].id,refs[2].category).code,'WRONG_CATEGORY');
  assert.ok(!refs.some(ref=>ref.id==='source.test.reference'||ref.id==='nose_a'));
});
test('schema must reject missing license array and caller must preserve snapshot',()=>{
  const hull=adapt();delete hull.acquisition.licenseIds;assert.equal(validate(hull),false);assert.throws(()=>extract(hull));
  const valid=adapt(),refs=extract(valid),before=valid.assetId;valid.assetId='asset.test.changed';assert.equal(refs[1].id,before);
  assert.throws(()=>extract({recordType:'loadout'}));
});
