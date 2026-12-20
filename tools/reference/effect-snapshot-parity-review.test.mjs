// Bounded shape parity only; no effect execution or authorization.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import Ajv2020 from 'ajv/dist/2020.js';
import {validateDraftEffects} from '../../packages/content-schema/validate-effects-draft.mjs';

const read=url=>JSON.parse(readFileSync(new URL(url,import.meta.url),'utf8'));
const schema=read('../../packages/content-schema/effects.v1.schema.json');
const fixtures=read('../../packages/content-schema/effects-fixtures.json');
const shape=new Ajv2020({strict:true}).compile(schema);

test('all ten draft variants retain shape and reject each omitted field',()=>{
  assert.equal(fixtures.valid.length,10);
  for(const value of fixtures.valid){
    assert.equal(shape(value),true,value.op);
    assert.equal(validateDraftEffects([value]).ok,true,value.op);
    for(const key of Object.keys(value)){
      const missing=structuredClone(value);delete missing[key];
      assert.equal(shape(missing),false,`${value.op}.${key}`);
      assert.equal(validateDraftEffects([missing]).ok,false,`${value.op}.${key}`);
    }
  }
});

test('numeric boundary and enum rejections match the draft schema',()=>{
  for(const [op,key,cases] of [
    ['grantCredits','amount',[[1,true],[1000000,true],[0,false],[1000001,false],[1.5,false]]],
    ['adjustStanding','delta',[[-1000,true],[1000,true],[0,false],[-1001,false],[1001,false]]],
  ]) for(const [number,accepted] of cases){
    const value=structuredClone(fixtures.valid.find(item=>item.op===op));value[key]=number;
    assert.equal(shape(value),accepted,`${op}:${number}`);
    assert.equal(validateDraftEffects([value]).ok,accepted,`${op}:${number}`);
  }
});

test('effect-list limit accepts 128 distinct JSON objects and rejects 129',()=>{
  const list=count=>Array.from({length:count},()=>structuredClone(fixtures.valid[0]));
  assert.equal(validateDraftEffects(list(128)).ok,true);
  assert.deepEqual(validateDraftEffects(list(129)),{ok:false,kind:'limits',reason:'max_effects'});
});
