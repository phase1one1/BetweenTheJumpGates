// Tests draft AST shape only, separately from runtime Boolean evaluation.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
import { booleanOperation } from '../../packages/content-schema/boolean-operation.mjs';

const schema=JSON.parse(await readFile(new URL('../../packages/content-schema/conditions.v1.schema.json',import.meta.url),'utf8'));
const valid=new Ajv2020({strict:true}).compile(schema);
const leaf=()=>({op:'hasFlag',version:1,flagId:'flag.fixture.missing',scope:'character'});
const group=(op,conditions)=>({op,version:1,conditions});
const neg=condition=>({op:'not',version:1,condition});

test('combinator shape requires supported versions, exact fields and proper nested ASTs',()=>{
  const wrong=[group('all',[]),group('any',[]),group('all',[true]),group('any',[null]),
    {...group('all',[leaf()]),version:2},{...group('all',[leaf()]),unexpected:true},
    {...neg(leaf()),condition:[leaf()]},{...neg(leaf()),conditions:[leaf()]},
    neg({...leaf(),version:2}),{op:'xor',version:1,conditions:[leaf()]}];
  for (const value of wrong) assert.equal(valid(value),false,JSON.stringify(value));
  assert.equal(valid(group('all',[neg(leaf())])),true);
});

test('fanout limit and local strict leaf bounds are structural decisions',()=>{
  assert.equal(valid(group('any',Array.from({length:32},leaf))),true);
  assert.equal(valid(group('any',Array.from({length:33},leaf))),false);
  const cargo={op:'hasCargo',version:1,itemId:'item.fixture.ore',scope:'character',quantity:1};
  assert.equal(valid(cargo),true);
  for (const update of [{quantity:0},{quantity:1.5},{quantity:1000001},{scope:'world'},
    {itemId:'item.fixture.ore\n'},{itemId:'ITEM.fixture.ore'},{payload:'arbitrary'}]) {
    assert.equal(valid({...cargo,...update}),false,JSON.stringify(update));
  }
});

test('schema validity does not evaluate the leaf, and errors are not Boolean inputs',()=>{
  assert.equal(valid(neg(leaf())),true);
  assert.deepEqual(booleanOperation('not',[undefined]),{ok:false,code:'INVALID_BOOLEAN'});
  assert.deepEqual(booleanOperation('all',[false,undefined]),{ok:false,code:'INVALID_BOOLEAN'});
});
