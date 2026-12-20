// Independent observations of draft parser and guard, not approved resource policy.
import test from 'node:test';
import assert from 'node:assert/strict';
import {parseStrictJsonDraft} from '../../packages/content-schema/strict-json-draft.mjs';
import {checkConditionLimits} from '../../packages/content-schema/condition-limits.mjs';
const parse=s=>parseStrictJsonDraft(new TextEncoder().encode(s));
const leaf=()=>({op:'hasFlag',version:1,flagId:'flag.fixture.test',scope:'character'});
const group=condition=>({op:'all',version:1,conditions:[condition]});

test('document parser cap measures total raw input bytes including whitespace',()=>{
  const max=1_048_576;
  assert.deepEqual(parse(' '.repeat(max-2)+'{}'),{});
  assert.throws(()=>parse(' '.repeat(max-1)+'{}'),e=>e.code==='max_bytes');
});
test('an AST that satisfies its guard can exceed parser depth when embedded',()=>{
  let tree=leaf();for(let i=1;i<32;i++)tree=group(tree);
  assert.equal(checkConditionLimits(tree).ok,true);
  assert.doesNotThrow(()=>parse(JSON.stringify(tree)));
  assert.throws(()=>parse(JSON.stringify({outer:{inner:tree}})),e=>e.code==='max_depth');
});
test('equal distinct JSON child objects are allowed but shared references and cycles fail guard',()=>{
  const content={op:'any',version:1,conditions:[leaf(),leaf()]};
  const decoded=parse(JSON.stringify(content));assert.equal(checkConditionLimits(decoded).ok,true);
  const same=leaf();content.conditions=[same,same];
  assert.deepEqual(checkConditionLimits(content),{ok:false,error:'repeated_reference'});
  const cycle={op:'not',version:1};cycle.condition=cycle;
  assert.deepEqual(checkConditionLimits(cycle),{ok:false,error:'repeated_reference'});
});
