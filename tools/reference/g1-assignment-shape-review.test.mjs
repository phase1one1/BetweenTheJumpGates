// Assignment shape review only; does not prove content references or fitting.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
const read=async name=>JSON.parse(await readFile(new URL(name,import.meta.url),'utf8'));
const ajv=new Ajv2020({strict:true});
ajv.addSchema(await read('../../packages/content-schema/content-id.v1.schema.json'));
const schema=await read('../../packages/content-schema/g1-records.v0.schema.json');
ajv.addSchema(schema);
const assignment=ajv.getSchema(`${schema.$id}#/$defs/assignment`);
const outfitId='outfit.human.light_pulse_cannon';

test('exactly one correctly typed slot or mount field is required',()=>{
  for(const v of [{slotId:'utility_a',outfitId},{mountId:'nose_a',outfitId}])assert.equal(assignment(v),true);
  for(const v of [{outfitId},{slotId:'utility_a',mountId:'nose_a',outfitId},
    {slotId:null,outfitId},{mountId:1,outfitId},{slotId:'',outfitId},
    {slotId:'utility_a',outfitId,extra:true},{slotId:'utility_a'}])assert.equal(assignment(v),false,JSON.stringify(v));
});
test('same local spelling in different namespaces is distinct, not an alias',()=>{
  const slot={slotId:'shared',outfitId},mount={mountId:'shared',outfitId};
  assert.equal(assignment(slot),true);assert.equal(assignment(mount),true);
  assert.notEqual(JSON.stringify(['slot',slot.slotId]),JSON.stringify(['mount',mount.mountId]));
});
test('valid assignment shape cannot resolve an absent outfit or prove mount fit',()=>{
  const unresolved={mountId:'nose_a',outfitId:'outfit.fixture.unknown'};
  assert.equal(assignment(unresolved),true);
});
