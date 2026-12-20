import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
const root=new URL('../../',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,root)));
const ajv=new Ajv2020({strict:true,allErrors:false});ajv.addSchema(await read('packages/content-schema/content-id.v1.schema.json'));
const validate=ajv.compile(await read('packages/content-schema/g1-records.v0.schema.json'));
const original=await read('content/fixtures/g1/loadout.meridian.json');
function adapted(){return {...structuredClone(original),recordType:'loadout',schemaVersion:0,contentVersion:'fixture.0',provenance:{tier:'inspired',note:'synthetic schema review',sourceRecordIds:[]}};}
test('v0 requires ammo but allows it and weaponGroups to be empty',()=>{
  const r=adapted();assert.equal(validate(r),true,JSON.stringify(validate.errors));
  delete r.ammo;assert.equal(validate(r),false);
  const empty=adapted();empty.ammo=[];empty.weaponGroups=[];assert.equal(validate(empty),true,JSON.stringify(validate.errors));
  empty.installed=[];assert.equal(validate(empty),false);
});
test('provenance source IDs are a distinct declared reference domain',()=>{
  const r=adapted();r.provenance={tier:'screen',note:'synthetic',sourceRecordIds:['source.test.reference']};
  assert.equal(validate(r),true,JSON.stringify(validate.errors));
  r.provenance.sourceRecordIds=[];assert.equal(validate(r),false);
});
