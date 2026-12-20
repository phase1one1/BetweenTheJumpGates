// Counterexamples to interpreting three numeric frontiers as full protocol proof.
import assert from 'node:assert/strict';
import test from 'node:test';

test('per-process frontier inequality cannot alone prevent disclosed ack regression after restart',()=>{
  const clientLastObserved=1;
  const recovered={D:1,P:1,S:0}; // e.g. last sent value was not durably recorded
  assert.ok(0<=recovered.S && recovered.S<=recovered.P && recovered.P<=recovered.D);
  const proposedNextAck=0;
  assert.ok(proposedNextAck>=recovered.S && proposedNextAck<=recovered.P);
  assert.ok(proposedNextAck<clientLastObserved);
  // This is a possible recovery implementation error. The revised candidate
  // resets volatile sent state but adds a persisted-floor/current-P send rule.
});

test('sent frontier does not prove delivery or application by a client',()=>{
  const committed={D:2,P:2,S:2};
  const deliveryWasLost=true;
  assert.ok(committed.S<=committed.P && committed.P<=committed.D);
  assert.equal(deliveryWasLost,true);
});
