import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
const root=new URL('../../',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,root)));
const ajv=new Ajv2020({strict:true,allErrors:false});
for(const file of ['content-id.v1.schema.json','g1-faction-candidate.v0.schema.json','g1-license-candidate.v0.schema.json','g1-visual-candidate.v0.schema.json','g1-collision-candidate.v0.schema.json','g1-outfit-candidate.v0.schema.json','g1-weapon-candidate.v0.schema.json']) ajv.addSchema(await read(`packages/content-schema/${file}`));
const validate=ajv.compile(await read('packages/content-schema/g1-candidate-bundle.v0.schema.json'));
const direct=await read('content/fixtures/g1-candidates/records.draft.json'),transitive=await read('content/fixtures/g1-candidates/transitive-records.draft.json');
test('both real draft candidate wrappers and their current families match',()=>{
  for(const bundle of [direct,transitive])assert.equal(validate(bundle),true,JSON.stringify(validate.errors));
});
test('rejects wrapper promotion, malformed family, unknown fields and identical duplicates',()=>{
  for(const mutate of [
    b=>{b.status='accepted';},b=>{b.provenance.schemaApproval='approved';},b=>{b.provenance.creatorAndAssetRightsReview='approved';},
    b=>{b.provenance.extra='unknown';},b=>{b.records[0].kind='unsupported';},b=>{b.records.push(structuredClone(b.records[0]));},
    b=>{b.records=[];},b=>{b.extra='execute';}
  ]){const value=structuredClone(direct);mutate(value);assert.equal(validate(value),false);}
});
test('whole-object uniqueness does not prove ID uniqueness',()=>{
  const bundle=structuredClone(direct),copy=structuredClone(bundle.records[0]);copy.displayName='Different display name';bundle.records.push(copy);
  assert.equal(validate(bundle),true,JSON.stringify(validate.errors));
  assert.equal(bundle.records.filter(r=>r.id===copy.id).length,2);
});
