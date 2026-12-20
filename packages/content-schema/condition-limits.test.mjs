import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkConditionLimits } from './condition-limits.mjs';

const leaf = () => ({op:'hasFlag',version:1,flagId:'flag.test.ready',scope:'run'});
const wrap = condition => ({op:'not',version:1,condition});
test('counts a JSON tree without evaluating conditions', () => {
  const root = {op:'all',version:1,conditions:[leaf(),wrap(leaf())]};
  assert.deepEqual(checkConditionLimits(root),{ok:true,nodes:4});
  assert.deepEqual(checkConditionLimits(root,{maxNodes:3}),{ok:false,error:'max_nodes'});
  assert.deepEqual(checkConditionLimits(root,{maxDepth:2}),{ok:false,error:'max_depth'});
});
test('iteratively rejects excessive depth, fanout, and cyclic or repeated references', () => {
  let deep = leaf(); for (let i=0;i<10000;i++) deep=wrap(deep);
  assert.deepEqual(checkConditionLimits(deep),{ok:false,error:'max_depth'});
  assert.deepEqual(checkConditionLimits({op:'any',conditions:Array.from({length:33},leaf)}),{ok:false,error:'max_fanout'});
  const loop = {op:'not'}; loop.condition = loop;
  assert.deepEqual(checkConditionLimits(loop),{ok:false,error:'repeated_reference'});
  const shared = leaf();
  assert.deepEqual(checkConditionLimits({op:'all',conditions:[shared,shared]}),{ok:false,error:'repeated_reference'});
});
test('rejects malformed nodes and caller attempts to raise hard caps', () => {
  for (const value of [null,[],42,{op:'mystery'},{op:'all',conditions:'no'}, {op:'not'}]) assert.equal(checkConditionLimits(value).ok,false);
  for (const options of [{maxDepth:65},{maxNodes:4097},{maxFanout:33},{maxNodes:0},{maxNodes:Infinity},{unexpected:1}]) assert.deepEqual(checkConditionLimits(leaf(),options),{ok:false,error:'invalid_limits'});
  const accessor = {}; Object.defineProperty(accessor,'op',{get(){throw Error('must not execute');}});
  assert.deepEqual(checkConditionLimits(accessor),{ok:false,error:'invalid_property'});
});
test('rejects accessor properties and malformed child arrays without invoking getters',()=>{
  let calls=0;
  const evilLeaf=leaf();Object.defineProperty(evilLeaf,'flagId',{enumerable:true,get(){calls++;throw Error('getter executed');}});
  assert.deepEqual(checkConditionLimits(evilLeaf),{ok:false,error:'invalid_property'});
  const children=[leaf()];Object.defineProperty(children,'0',{enumerable:true,get(){calls++;throw Error('getter executed');}});
  assert.deepEqual(checkConditionLimits({op:'all',conditions:children}),{ok:false,error:'invalid_children'});
  const options={};Object.defineProperty(options,'maxNodes',{enumerable:true,get(){calls++;throw Error('getter executed');}});
  assert.deepEqual(checkConditionLimits(leaf(),options),{ok:false,error:'invalid_limits'});
  const sparse=new Array(1);assert.deepEqual(checkConditionLimits({op:'any',conditions:sparse}),{ok:false,error:'invalid_children'});
  const extra=[leaf()];extra.extra=true;assert.deepEqual(checkConditionLimits({op:'all',conditions:extra}),{ok:false,error:'invalid_children'});
  assert.equal(calls,0);
});
