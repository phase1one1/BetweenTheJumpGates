// Offline spelling checks only; no filesystem resolution or authorization.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import Ajv2020 from 'ajv/dist/2020.js';

const read=async path=>JSON.parse(await readFile(new URL(`../../${path}`,import.meta.url)));
const ajv=new Ajv2020({strict:true});
ajv.addSchema(await read('packages/content-schema/content-id.v1.schema.json'));
const validate=ajv.compile(await read('packages/content-schema/g1-visual-candidate.v0.schema.json'));
const records=await read('content/fixtures/g1-candidates/records.draft.json');
const sample=records.records.find(record=>record.kind==='visual_asset');

test('mixed-case reserved basenames and reserved directory segments are rejected',()=>{
  for(const provenanceRecord of ['assets/manifests/CoN.json','assets/manifests/pRn.part.md','assets/manifests/LpT1.draft.json','assets/source/human/com1/part.md','assets/source/human/nul/nested/record.md']){
    assert.equal(validate({...sample,provenanceRecord}),false,provenanceRecord);
  }
});

test('ordinary component lookalikes do not trigger the device-name pattern',()=>{
  for(const provenanceRecord of ['assets/manifests/COM10.json','assets/manifests/console.md','assets/source/human/com1x/record.md','assets/source/human/lpt0/record.md']){
    assert.equal(validate({...sample,provenanceRecord}),true,provenanceRecord);
  }
  assert.equal(validate({...sample,candidateRuntimePath:'assets/runtime/human/lpt0.glb'}),true);
});
