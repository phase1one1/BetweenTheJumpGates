// Counterexamples against the finite reference, not server behavior.
import test from 'node:test';
import assert from 'node:assert/strict';
import {initial,commitShot,commitEmptyTick,mapProjection,publishThrough,recover} from './ammo-publication-frontier-draft.mjs';

test('model rejects skipped intermediate tick and requires explicit contiguous advancement',()=>{
  const t1=commitShot(initial(),'shot-a',1);
  assert.throws(()=>mapProjection(t1,'shot-a',3,0),/Invalid mapping/);
  const t2=commitEmptyTick(t1,2),t3=mapProjection(t2,'shot-a',3,0);
  assert.equal(publishThrough(t3,2).publishedTick,2);
});
test('recovery accepts fabricated inconsistent snapshots unless caller verifies them',()=>{
  const corrupt={lot:1,shot:{actionId:'shot-a',tick:1},roomTick:1,mapping:null,publishedTick:0};
  assert.deepEqual(recover(corrupt),corrupt); // spent shot with undecremented lot
});
test('single-shot event identity does not include payload or generation evidence',()=>{
  const s=commitShot(initial(),'shot-a',1);
  assert.equal(commitShot(s,'shot-a',1),s); // model has no actor, mount or payload to compare
  assert.equal(mapProjection(s,'shot-a',2,0).mapping.eventId,'shot-a');
});
