// Abstract counterexamples, not a durable room or database implementation.
import test from 'node:test';
import assert from 'node:assert/strict';
test('outbox projection must not debit the already-committed magazine twice',()=>{
  const before=2,afterShot=before-1;
  const correctProjection=afterShot;
  const brokenProjection=afterShot-1;
  assert.equal(correctProjection,1);assert.equal(brokenProjection,0);
});
test('mapping at later tick must not respawn an already committed projectile',()=>{
  const t1={shotId:'shot-a',spawnTick:10};
  const t2={operationId:'shot-a',mappingTick:11};
  const correct=[t1];const broken=[t1,{shotId:t2.operationId,spawnTick:t2.mappingTick}];
  assert.equal(correct.length,1);assert.equal(new Set(broken.map(e=>e.shotId)).size,1);assert.equal(broken.length,2);
});
test('gating every internal tick on earlier publication blocks the mapping needed for that publication',()=>{
  const waits=new Map([['publish-tick-10','mapping-tick-11'],['mapping-tick-11','publish-tick-10']]);
  assert.equal(waits.get(waits.get('publish-tick-10')),'publish-tick-10');
});
test('retries after committed mapping preserve original mapping tick and order',()=>{
  const committed={event:'shot-a',sequence:1,tick:11,order:0};
  const retry={...committed};assert.deepEqual(retry,committed);
  const broken={...retry,tick:12};assert.notDeepEqual(broken,committed);
});
