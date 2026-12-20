import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initial,commitShot,commitEmptyTick,mapProjection,publishThrough,recover} from './ammo-publication-frontier-draft.mjs';

test('uncommitted T1 has no durable debit or shot',()=>{
  const durable=initial();const speculative=commitShot(durable,'shot-a',1);
  assert.equal(speculative.lot,0);assert.deepEqual(recover(durable),initial());
});
test('T1 commit blocks dependent publication; internal T2 can proceed',()=>{
  const t1=commitShot(initial(),'shot-a',1);
  assert.equal(t1.lot,0);assert.throws(()=>publishThrough(t1,1),/pending/);
  const t2=mapProjection(t1,'shot-a',2,0);
  assert.equal(t2.mapping.projection,0);assert.equal(publishThrough(t2,2).publishedTick,2);
});
test('crash after T1 reuses debit and shot; no duplicate before T2',()=>{
  const t1=recover(commitShot(initial(),'shot-a',1));
  assert.equal(commitShot(t1,'shot-a',1),t1);assert.equal(t1.lot,0);
  assert.throws(()=>commitShot(t1,'shot-b',1),/Conflicting/);
  assert.throws(()=>publishThrough(t1,1),/pending/);
  const t2=commitEmptyTick(t1,2),t3=mapProjection(t2,'shot-a',3,1);
  assert.equal(publishThrough(t3,3).publishedTick,3);
});
test('crash after T2 preserves original mapping and avoids second debit',()=>{
  const t2=mapProjection(commitShot(initial(),'shot-a',1),'shot-a',2,4);
  const recovered=recover(t2),redelivered=mapProjection(recovered,'shot-a',9,0);
  assert.deepEqual(redelivered.mapping,{eventId:'shot-a',tick:2,order:4,projection:0});
  assert.equal(redelivered.lot,0);assert.equal(publishThrough(redelivered,2).publishedTick,2);
});
test('invalid mappings and out-of-order publication fail closed',()=>{
  const t1=commitShot(initial(),'shot-a',1);
  assert.throws(()=>mapProjection(t1,'other',2,0));assert.throws(()=>mapProjection(t1,'shot-a',1,0));
  assert.throws(()=>publishThrough(t1,2));
  const published=publishThrough(mapProjection(t1,'shot-a',2,0),2);
  assert.throws(()=>publishThrough(published,1));
});

test('committed tick prefix cannot skip and empty ticks cannot bypass publication barrier',()=>{
  const t1=commitShot(initial(),'shot-a',1);
  assert.throws(()=>commitEmptyTick(t1,3),/Noncontiguous/);
  assert.throws(()=>mapProjection(t1,'shot-a',3,0),/Invalid mapping/);
  const t2=commitEmptyTick(t1,2);
  assert.throws(()=>publishThrough(t2,2),/pending/);
  const t3=mapProjection(t2,'shot-a',3,0);
  assert.equal(publishThrough(t3,3).publishedTick,3);
});
