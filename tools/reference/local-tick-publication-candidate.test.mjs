// Ordering counterexamples only; no actual storage, protocol or scheduler.
import test from 'node:test';
import assert from 'node:assert/strict';
function canPublishCommitted(tick){return tick.durable===true;}
test('a tentative local tick cannot be published as committed',()=>{
  const tick={durable:false,localEvents:['shot']};
  assert.equal(canPublishCommitted(tick),false);assert.notEqual(tick.localEvents.length,0);
  tick.durable=true;assert.equal(canPublishCommitted(tick),true);
});
test('publishing local events before a failed commit creates a ghost committed result',()=>{
  const tick={durable:false,localEvents:['shot']},brokenPublication={committed:true,events:tick.localEvents};
  const afterCrash={durableTicks:[]};assert.equal(brokenPublication.committed,true);assert.equal(afterCrash.durableTicks.length,0);assert.equal(canPublishCommitted(tick),false);
});
test('a committed tick with lost notification need not be recommitted',()=>{
  const tick={durable:true,localEvents:['shot'],commitCount:1};let notifications=0;
  if(canPublishCommitted(tick))notifications++;
  assert.equal(notifications,1);assert.equal(tick.commitCount,1);
});
test('a transport receipt is not modeled as a committed event',()=>{
  const tick={durable:false},receipt={received:true};assert.equal(receipt.received,true);assert.equal(canPublishCommitted(tick),false);
});
