// Schema/operator-boundary review only; not a condition evaluator.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';

const schema = JSON.parse(await readFile(new URL('../../packages/content-schema/conditions.v1.schema.json',import.meta.url),'utf8'));
const valid = new Ajv2020({strict:true}).compile(schema);
const leaf = {op:'hasFlag',version:1,flagId:'flag.fixture.value',scope:'character'};
const all = conditions => ({op:'all',version:1,conditions});
const any = conditions => ({op:'any',version:1,conditions});
const not = condition => ({op:'not',version:1,condition});
const fold = (op,values) => {
  if (!['all','any','not'].includes(op) || !Array.isArray(values) ||
      (op === 'not' ? values.length !== 1 : values.length === 0) ||
      Array.from(values).some(v => typeof v !== 'boolean')) return {ok:false};
  return {ok:true,value:op === 'not' ? !values[0] : op === 'all' ? values.every(Boolean) : values.some(Boolean)};
};

test('draft schema rejects empty combinators and accepts a single child with its own AST shape', () => {
  for (const input of [all([]),any([]),not(),not([leaf])]) assert.equal(valid(input),false);
  for (const input of [all([leaf]),any([leaf]),not(leaf)]) assert.equal(valid(input),true);
  // Input to the value operation is Boolean, not the child AST object.
  assert.deepEqual(fold('not',[leaf]),{ok:false});
  assert.deepEqual(fold('not',[false]),{ok:true,value:true});
});

test('vacuous host-language defaults would silently admit invalid empty AST', () => {
  assert.equal([].every(Boolean),true); assert.equal([].some(Boolean),false);
  assert.deepEqual(fold('all',[]),{ok:false}); assert.deepEqual(fold('any',[]),{ok:false});
});

test('unknown and invalid leaves must not become Booleans or be masked by decisive prefixes', () => {
  assert.equal(!undefined,true); assert.equal(!null,true);
  for (const value of [undefined,null,'unavailable']) {
    assert.deepEqual(fold('not',[value]),{ok:false});
    assert.deepEqual(fold('all',[false,value]),{ok:false});
    assert.deepEqual(fold('any',[true,value]),{ok:false});
  }
  // Schema validates syntax, not whether this flag is registered or readable.
  assert.equal(valid(not(leaf)),true);
});
