import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
const root=new URL('../../',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,root)));
const ajv=new Ajv2020({strict:true,allErrors:false});
ajv.addSchema(await read('packages/content-schema/content-id.v1.schema.json'));
const validate=ajv.compile(await read('packages/content-schema/g1-visual-candidate.v0.schema.json'));
const direct=await read('content/fixtures/g1-candidates/records.draft.json'),transitive=await read('content/fixtures/g1-candidates/transitive-records.draft.json');
const candidates=[...direct.records,...transitive.records].filter(r=>r.kind==='visual_asset');
test('five actual WIP visual candidates pass the narrow draft shape',()=>{
  assert.equal(candidates.length,5);
  for(const candidate of candidates) assert.equal(validate(candidate),true,JSON.stringify(validate.errors));
});
test('rejects invalid type, unknown fields, fake approval and unsafe-looking paths',()=>{
  const sample=candidates[0];
  for(const change of [
    r=>{delete r.id;},r=>{r.kind='weapon';},r=>{r.status='accepted';},r=>{r.extra='unknown';},
    r=>{r.candidateRuntimePath='assets/runtime/human/../secret.glb';},
    r=>{r.candidateRuntimePath='assets/runtime/human/model.glb\n';},
    r=>{r.provenanceRecord='assets/source/human/../private.json';},
    r=>{r.provenanceRecord='https://example.invalid/record.md';},
  ]) {const record=structuredClone(sample);change(record);assert.equal(validate(record),false);}
});
test('rejects reserved Windows device basenames and accepts ordinary lookalikes',()=>{
  const sample=candidates[0];
  for(const path of ['assets/runtime/human/con.glb','assets/runtime/human/prn.part.glb','assets/runtime/human/aux.glb','assets/runtime/human/nul.glb','assets/runtime/human/com1.glb','assets/runtime/human/lpt9.glb','assets/runtime/human/model.glb:stream','assets/runtime/human/model.glb.']) {
    const record={...sample,candidateRuntimePath:path};assert.equal(validate(record),false,path);
  }
  for(const path of ['assets/source/human/nul/record.md','assets/source/human/con.md','assets/manifests/COM1.json','assets/manifests/lpt9.draft.json']) {
    const record={...sample,provenanceRecord:path};assert.equal(validate(record),false,path);
  }
  for(const path of ['assets/runtime/human/console.glb','assets/runtime/human/com0.glb','assets/runtime/human/com10.glb','assets/runtime/human/lpt10.glb']) {
    const record={...sample,candidateRuntimePath:path};assert.equal(validate(record),true,path);
  }
});
