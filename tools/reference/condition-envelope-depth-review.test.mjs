// Synthetic envelope and draft parser/guard; not an approved wire format.
import test from 'node:test';
import assert from 'node:assert/strict';
import {parseStrictJsonDraft} from '../../packages/content-schema/strict-json-draft.mjs';
import {checkConditionLimits} from '../../packages/content-schema/condition-limits.mjs';
const leaf=()=>({op:'hasFlag',version:1,flagId:'flag.fixture.value',scope:'character'});
const all=child=>({op:'all',version:1,conditions:[child]});
const neg=child=>({op:'not',version:1,condition:child});
const chain=(n,wrap)=>{let tree=leaf();for(let i=1;i<n;i++)tree=wrap(tree);return tree;};
const envelope=condition=>({format:'b5.condition-fixture.v1',condition});
const parse=v=>parseStrictJsonDraft(new TextEncoder().encode(JSON.stringify(v)));

test('one envelope plus 32 all-nodes uses exactly 64 JSON containers',()=>{
  const value=parse(envelope(chain(32,all)));
  assert.equal(checkConditionLimits(value.condition).ok,true);
  assert.throws(()=>parse(envelope(chain(33,all))),e=>e.code==='max_depth');
});
test('unary not has different container use but the same AST node-depth cap',()=>{
  const accepted=parse(envelope(chain(32,neg)));assert.equal(checkConditionLimits(accepted.condition).ok,true);
  const tooDeep=parse(envelope(chain(33,neg)));
  assert.deepEqual(checkConditionLimits(tooDeep.condition),{ok:false,error:'max_depth'});
});
test('extra outer wrapper consumes depth and breaks the advertised envelope boundary',()=>{
  assert.throws(()=>parse({wrapper:envelope(chain(32,all))}),e=>e.code==='max_depth');
});
test('parser rejects duplicate decoded envelope keys before mapping',()=>{
  const raw='{"format":"x","for\\u006dat":"y","condition":{}}';
  assert.throws(()=>parseStrictJsonDraft(new TextEncoder().encode(raw)),e=>e.code==='duplicate_key');
});
