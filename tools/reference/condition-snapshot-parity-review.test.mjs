// Independent parity check over bounded ordinary JSON values; no evaluator.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import Ajv2020 from 'ajv/dist/2020.js';
import {validateDraftCondition} from '../../packages/content-schema/validate-condition-draft.mjs';

const schema=JSON.parse(readFileSync(new URL('../../packages/content-schema/conditions.v1.schema.json',import.meta.url),'utf8'));
const shape=new Ajv2020({strict:true}).compile(schema);
const leaf=()=>({op:'hasFlag',version:1,flagId:'flag.example.ready',scope:'world'});
const variants=[
  {op:'all',version:1,conditions:[leaf()]},
  {op:'any',version:1,conditions:[leaf()]},
  {op:'not',version:1,condition:leaf()},
  {op:'compare',version:1,metricId:'metric.example.value',scope:'character',operator:'gte',value:5},
  leaf(),
  {op:'hasLicense',version:1,licenseId:'license.example.one',scope:'character'},
  {op:'hasCargo',version:1,itemId:'item.example.one',scope:'character',quantity:2},
];

test('snapshot preserves every supported variant and rejects omitted required fields',()=>{
  for(const value of variants){
    assert.equal(shape(value),true,value.op);
    assert.equal(validateDraftCondition(value).ok,true,value.op);
    for(const key of Object.keys(value)){
      const missing=structuredClone(value);delete missing[key];
      assert.equal(shape(missing),false,`${value.op}.${key}`);
      assert.equal(validateDraftCondition(missing).ok,false,`${value.op}.${key}`);
    }
  }
});

test('numeric schema boundaries survive snapshot without widening',()=>{
  for(const [op,key,values] of [
    ['compare','value',[[-1000000000,true],[1000000000,true],[-1000000001,false],[1000000001,false],[1.5,false]]],
    ['hasCargo','quantity',[[1,true],[1000000,true],[0,false],[1000001,false],[1.5,false]]],
  ]) for(const [number,accepted] of values){
    const value=structuredClone(variants.find(item=>item.op===op));value[key]=number;
    assert.equal(shape(value),accepted,`${op}:${number}`);
    assert.equal(validateDraftCondition(value).ok,accepted,`${op}:${number}`);
  }
});

test('snapshot accepts bounded fanout and depth and rejects the next step',()=>{
  const all=count=>({op:'all',version:1,conditions:Array.from({length:count},leaf)});
  assert.equal(validateDraftCondition(all(32)).ok,true);
  assert.deepEqual(validateDraftCondition(all(33)),{ok:false,kind:'limits',reason:'max_fanout'});
  let node=leaf();for(let i=1;i<32;i++)node={op:'not',version:1,condition:node};
  assert.equal(validateDraftCondition(node).ok,true);
  assert.deepEqual(validateDraftCondition({op:'not',version:1,condition:node}),{ok:false,kind:'limits',reason:'max_depth'});
});
