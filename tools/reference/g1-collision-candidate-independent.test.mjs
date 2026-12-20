// Independent draft shape checks, not collision geometry or authorization.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import Ajv2020 from 'ajv/dist/2020.js';

const read=async path=>JSON.parse(await readFile(new URL(`../../${path}`,import.meta.url)));
const ajv=new Ajv2020({strict:true});
ajv.addSchema(await read('packages/content-schema/content-id.v1.schema.json'));
const schema=await read('packages/content-schema/g1-collision-candidate.v0.schema.json');
const validate=ajv.compile(schema);
const records=(await read('content/fixtures/g1-candidates/records.draft.json')).records;
const candidate=records.find(record=>record.id==='collision.ship.human.meridian');

test('each declared placeholder field is necessary and remains explicitly unresolved',()=>{
  assert.equal(validate(candidate),true);
  for(const key of schema.required){
    const missing=structuredClone(candidate);delete missing[key];
    assert.equal(validate(missing),false,key);
  }
  for(const key of ['broadPhase','physicalProxy','hitRegions']){
    assert.equal(validate({...candidate,[key]:{status:'unresolved'}}),false,key);
    assert.equal(validate({...candidate,[key]:'accepted'}),false,key);
  }
});

test('generic ID syntax alone does not establish collision identity or resolution',()=>{
  assert.equal(validate({...candidate,id:'weapon.test.misclassified'}),true);
  assert.equal(candidate.physicalProxy,'unresolved');
});
