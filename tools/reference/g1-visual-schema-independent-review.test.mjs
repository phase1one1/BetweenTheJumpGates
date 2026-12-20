// Shape-only counterexamples; no attempt to open device paths or links.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
const root=new URL('../../',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,root),'utf8'));
const ajv=new Ajv2020({strict:true});ajv.addSchema(await read('packages/content-schema/content-id.v1.schema.json'));
const validate=ajv.compile(await read('packages/content-schema/g1-visual-candidate.v0.schema.json'));
const sample={id:'asset.fixture.visual',kind:'visual_asset',candidateRuntimePath:'assets/runtime/human/missing.glb',provenanceRecord:'assets/manifests/missing.md',status:'wip_not_accepted'};

test('shape accepts syntactically plausible but unverified absent paths and unrelated ID namespaces',()=>{
  assert.equal(validate(sample),true);
  assert.equal(validate({...sample,id:'weapon.fixture.fake'}),true); // category mapping not part of syntax
});
test('Windows device names are rejected as complete path components, including extensions',()=>{
  for(const name of ['con.glb','prn.glb','aux.glb','nul.glb','com1.glb','com9.v001.glb','lpt1.glb','lpt9.extra.glb'])
    assert.equal(validate({...sample,candidateRuntimePath:`assets/runtime/human/${name}`}),false,name);
  for(const path of ['assets/source/human/aux/provenance.md','assets/manifests/con.v1/file.md','assets/manifests/NuL.md','assets/manifests/CoM1.backup.json','assets/manifests/LpT9.md'])
    assert.equal(validate({...sample,provenanceRecord:path}),false,path);
});
test('non-device lookalikes remain valid lexical names',()=>{
  for(const name of ['conifer.glb','com0.glb','com10.glb','lpt0.glb','lpt10.glb','auxiliary.glb'])
    assert.equal(validate({...sample,candidateRuntimePath:`assets/runtime/human/${name}`}),true,name);
  assert.equal(validate({...sample,provenanceRecord:'assets/manifests/com10/Nulled.md'}),true);
});
test('malformed traversal and foreign path spellings still fail lexical shape',()=>{
  for(const path of ['assets/runtime/human/../x.glb','assets/runtime/human/%2e%2e/x.glb','assets\\runtime\\human\\x.glb','assets/runtime/human/x.glb\n'])
    assert.equal(validate({...sample,candidateRuntimePath:path}),false,path);
});
