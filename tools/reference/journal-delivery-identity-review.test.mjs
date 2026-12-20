// Test-only in-memory committed-map model. No real durable journal or router.
import test from 'node:test';
import assert from 'node:assert/strict';
const key = event => JSON.stringify([event.campaign,event.operation,event.effect,event.recipient]);
function apply(log,event,tick,order,currentGeneration) {
  if (event.generation!==currentGeneration) return {status:'stale'};
  const id=key(event),previous=log.get(id);
  if(previous) return previous.fingerprint===event.fingerprint ? {status:'duplicate',tick:previous.tick,order:previous.order} : {status:'conflict'};
  log.set(id,{tick,order,fingerprint:event.fingerprint});return {status:'committed',tick,order};
}
const event=()=>({campaign:'campaign-a',operation:'op-a',effect:0,recipient:'room-a',generation:1,fingerprint:'payload-a'});

test('redelivery after committed mapping returns original tick and order',()=>{
  const log=new Map(),e=event();assert.equal(apply(log,e,10,2,1).status,'committed');
  assert.deepEqual(apply(log,e,11,0,1),{status:'duplicate',tick:10,order:2});assert.equal(log.size,1);
});
test('same operation can have multiple effects and recipients without accidental suppression',()=>{
  const log=new Map(),a=event(),b={...a,effect:1,fingerprint:'payload-b'},c={...a,recipient:'room-b'};
  for(const e of [a,b,c]) assert.equal(apply(log,e,10,0,1).status,'committed');
  assert.equal(log.size,3);
  assert.equal(new Set([a,b,c].map(x=>x.operation)).size,1); // operation-only key is broken
});
test('same delivery identity with altered immutable payload is a conflict, not duplicate',()=>{
  const log=new Map(),e=event();apply(log,e,10,0,1);
  assert.deepEqual(apply(log,{...e,fingerprint:'different'},11,0,1),{status:'conflict'});
});
test('a stale generation cannot apply, and uncommitted application has no dedup record',()=>{
  const log=new Map(),e=event();assert.deepEqual(apply(log,e,10,0,2),{status:'stale'});assert.equal(log.size,0);
  // Simulate crash before commit by discarding a tentative log, then retry in a fresh tick.
  const tentative=new Map(log);apply(tentative,e,10,0,1);
  assert.equal(log.size,0);assert.equal(apply(log,e,11,0,1).status,'committed');
});
