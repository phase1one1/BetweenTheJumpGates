// Independent schema/fit boundary checks, not a production fit validator.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
const read=async path=>JSON.parse(await readFile(new URL(path,import.meta.url),'utf8'));
const ajv=new Ajv2020({strict:true});
ajv.addSchema(await read('../../packages/content-schema/content-id.v1.schema.json'));
const schema=await read('../../packages/content-schema/g1-records.v0.schema.json');ajv.addSchema(schema);
const slot=ajv.getSchema(`${schema.$id}#/$defs/slot`),mount=ajv.getSchema(`${schema.$id}#/$defs/mount`);

test('draft location schemas reject invalid size types and enforce their draft 1..16 bounds',()=>{
  for(const size of [true,'1',null,0,-1,0.5,17,NaN,Infinity]) {
    assert.equal(slot({id:'utility_a',kind:'utility',maxSize:size}),false,String(size));
    assert.equal(mount({id:'nose_a',socket:'mount_nose_a',kind:'fixed_weapon',maxSize:size}),false,String(size));
  }
  for(const size of [1,16])assert.equal(slot({id:'utility_a',kind:'utility',maxSize:size}),true);
});
test('slot/mount schema kind boundaries differ from the narrower fixture fit matrix',()=>{
  assert.equal(slot({id:'utility_a',kind:'fixed_weapon',maxSize:1}),false);
  assert.equal(mount({id:'nose_a',socket:'mount_nose_a',kind:'utility',maxSize:1}),false);
  assert.equal(slot({id:'utility_a',kind:'drive',maxSize:1}),true); // another valid schema kind, not this candidate matrix
});
test('valid individual location shape does not establish outfit fit',()=>{
  const location={id:'nose_a',socket:'mount_nose_a',kind:'fixed_weapon',maxSize:1};
  const sameSize={kind:'fixed_weapon',size:1,busAndRecoil:'unresolved'};
  const tooLarge={kind:'fixed_weapon',size:2};
  assert.equal(mount(location),true);
  assert.equal(sameSize.size<=location.maxSize,true);assert.equal(sameSize.busAndRecoil,'unresolved');
  assert.equal(tooLarge.size<=location.maxSize,false);
});
