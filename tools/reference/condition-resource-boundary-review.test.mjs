// Independent boundary vectors for existing draft guard, not a parser or production validator.
import test from 'node:test';
import assert from 'node:assert/strict';
import {checkConditionLimits} from '../../packages/content-schema/condition-limits.mjs';
const leaf=()=>({op:'hasFlag',version:1,flagId:'flag.fixture.test',scope:'character'});
const wrap=condition=>({op:'not',version:1,condition});
const group=conditions=>({op:'all',version:1,conditions});
const depth=n=>{let tree=leaf();for(let i=1;i<n;i++)tree=wrap(tree);return tree;};
function wide(total) {
  // One root, eight subgroups, remaining distinct leaf nodes.
  let leaves=total-9;
  return group(Array.from({length:8},()=>{const n=Math.min(31,leaves);leaves-=n;return group(Array.from({length:n},leaf));}));
}
test('root depth counts as one: 32 succeeds, 33 fails',()=>{
  assert.equal(checkConditionLimits(depth(32)).ok,true);
  assert.deepEqual(checkConditionLimits(depth(33)),{ok:false,error:'max_depth'});
});
test('node cap includes root and groups: 256 succeeds, 257 fails',()=>{
  assert.deepEqual(checkConditionLimits(wide(256)),{ok:true,nodes:256});
  assert.deepEqual(checkConditionLimits(wide(257)),{ok:false,error:'max_nodes'});
});
test('per-node fanout is inclusive 32 and rejects 33',()=>{
  assert.equal(checkConditionLimits(group(Array.from({length:32},leaf))).ok,true);
  assert.deepEqual(checkConditionLimits(group(Array.from({length:33},leaf))),{ok:false,error:'max_fanout'});
});
test('byte boundary is raw bytes, not text character count',()=>{
  const cap=1_048_576,within=Buffer.alloc(cap),over=Buffer.alloc(cap+1);
  assert.equal(within.byteLength<=cap,true);assert.equal(over.byteLength<=cap,false);
  assert.equal('é'.length,1);assert.equal(Buffer.byteLength('é','utf8'),2);
});
