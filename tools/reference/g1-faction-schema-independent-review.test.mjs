// Shape review only; none of these records grants faction standing or access.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
const root=new URL('../../',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,root),'utf8'));
const ajv=new Ajv2020({strict:true});ajv.addSchema(await read('packages/content-schema/content-id.v1.schema.json'));
const validate=ajv.compile(await read('packages/content-schema/g1-faction-candidate.v0.schema.json'));
const actual=(await read('content/fixtures/g1-candidates/records.draft.json')).records.find(r=>r.id==='faction.earth');
test('required unresolved policy fields reject null, missing, spoofed types or nested behavior',()=>{
  for(const key of ['standingPolicy','vendorPolicy'])for(const value of [null,true,{},['unresolved'],'UNRESOLVED','unresolved\n']){
    const record={...actual,[key]:value};assert.equal(validate(record),false,`${key}: ${JSON.stringify(value)}`);
  }
  for(const key of ['id','kind','displayName','status','standingPolicy','vendorPolicy']){
    const record={...actual};delete record[key];assert.equal(validate(record),false,key);
  }
});
test('unknown fields cannot attach standing or authorization logic',()=>{
  for(const [key,value] of [['standing',100],['permissions',['buy']],['condition',{hasFlag:'access'}],['schemaVersion',0]])
    assert.equal(validate({...actual,[key]:value}),false,key);
});
test('generic valid IDs and nonblank control-containing display text show shape is not provenance or presentation safety',()=>{
  assert.equal(validate({...actual,id:'weapon.fixture.example'}),true);
  assert.equal(validate({...actual,displayName:'Earth\u0000'}),true);
  assert.equal(validate({...actual,displayName:'\t \n'}),false);
});
