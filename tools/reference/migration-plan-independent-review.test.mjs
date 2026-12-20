// Review of isolated draft compiler; no SQL is executed.
import test from 'node:test';
import assert from 'node:assert/strict';
import {compileMigrationPlanDraft as compile} from './migration-plan-draft.mjs';
const plan=()=>({version:1,operations:[{kind:'create_table',table:'fixture_pilot',columns:[
  {name:'name',type:'text',nullable:false},{name:'active',type:'boolean',nullable:true}]}]});

test('known digest and SQL are stable across property-order differences',()=>{
  const result=compile(plan());
  assert.equal(result.sha256,'d28eb6fcccbd21aa2c7e045568618daffdbfe0e5c3b8d97261a99b0f88e4c8f2');
  const x={operations:[{columns:[{nullable:false,type:'text',name:'name'},{nullable:true,type:'boolean',name:'active'}],table:'fixture_pilot',kind:'create_table'}],version:1};
  assert.deepEqual(compile(x),result);
});
test('draft rejects PostgreSQL system-column names',()=>{
  for(const name of ['ctid','tableoid','xmin','cmin','xmax','cmax']) {
    const x=plan();x.operations[0].columns[0].name=name;
    assert.throws(()=>compile(x),/System column name is reserved/);
  }
});
test('duplicate JSON keys disappear before the compiler can inspect them',()=>{
  const serialized='{"version":2,"version":1,"operations":[{"kind":"create_table","table":"x","columns":[{"name":"c","type":"text","nullable":true}]}]}';
  const decoded=JSON.parse(serialized);assert.equal(decoded.version,1);assert.equal(compile(decoded).statements.length,1);
});
test('ordinary JSON-derived sparse arrays are impossible but adversarial executable arrays run iterator code',()=>{
  const doc=plan(); let called=false;
  Object.defineProperty(doc.operations,Symbol.iterator,{value:function*(){called=true;yield* [plan().operations[0]];}});
  compile(doc); assert.equal(called,true);
  const sparse=plan();sparse.operations=Array(1);assert.throws(()=>compile(sparse),TypeError);
});
