// Component-level review; snapshotReview itself is test-private.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
import {createG1HullLocalIdentity} from '../../packages/content-schema/g1-hull-local-identity.mjs';
const root=new URL('../../',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,root),'utf8'));
const ajv=new Ajv2020({strict:true});ajv.addSchema(await read('packages/content-schema/content-id.v1.schema.json'));
const validate=ajv.compile(await read('packages/content-schema/g1-records.v0.schema.json'));
const hull=await read('content/fixtures/g1/ship.meridian.json'),original=await read('content/fixtures/g1/loadout.meridian.json');
function adapt(r,type){return {...structuredClone(r),recordType:type,schemaVersion:0,contentVersion:'fixture.0',provenance:{tier:'inspired',note:'Synthetic review',sourceRecordIds:[]}};}
test('mount lookup rejects missing and slot-only IDs without cross-namespace fallback',()=>{
  const h=adapt(hull,'hull'),index=createG1HullLocalIdentity(h);assert.equal(validate(h),true);
  assert.equal(index.resolve('mount','missing_mount').ok,false);assert.equal(index.resolve('mount','utility_a').ok,false);
  assert.equal(index.resolve('slot','utility_a').ok,true);assert.equal(index.resolve('mount','nose_a').ok,true);
});
test('a schema-valid group can name an existing mount with no installed outfit',()=>{
  const l=adapt(original,'loadout'),h=adapt(hull,'hull');l.weaponGroups[0].mountIds=['rack_a'];
  assert.equal(validate(l),true,JSON.stringify(validate.errors));assert.equal(createG1HullLocalIdentity(h).resolve('mount','rack_a').ok,true);
  assert.equal(l.installed.some(x=>x.mountId==='rack_a'),false);
});
test('distinct whole group objects can reuse a group number under draft uniqueItems',()=>{
  const l=adapt(original,'loadout');l.weaponGroups.push({group:1,mountIds:['rack_a']});
  assert.equal(validate(l),true,JSON.stringify(validate.errors));assert.equal(l.weaponGroups.filter(g=>g.group===1).length,2);
});
test('the draft shape permits different groups to name the same existing mount',()=>{
  const l=adapt(original,'loadout'),h=adapt(hull,'hull');l.weaponGroups.push({group:2,mountIds:['nose_a']});
  assert.equal(validate(l),true,JSON.stringify(validate.errors));
  const index=createG1HullLocalIdentity(h);assert.equal(index.resolve('mount','nose_a').ok,true);
  assert.equal(l.weaponGroups.filter(g=>g.mountIds.includes('nose_a')).length,2);
});
