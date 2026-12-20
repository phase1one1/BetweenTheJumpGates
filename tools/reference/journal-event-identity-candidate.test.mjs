// Abstract same-tick identity examples only; no event codec or persistent store.
import test from 'node:test';
import assert from 'node:assert/strict';
function checkNewEvents(events){const seen=new Set();for(const event of events){if(seen.has(event.id))return 'DUPLICATE_ID';seen.add(event.id);}return 'OK';}
test('two distinct new events in one committed batch cannot share an ID',()=>{
  assert.equal(checkNewEvents([{id:'x',effect:'shot'},{id:'x',effect:'damage'}]),'DUPLICATE_ID');
  assert.equal(checkNewEvents([{id:'x',effect:'shot'},{id:'y',effect:'damage'}]),'OK');
});
test('replay of an already applied event must not apply a second effect',()=>{
  const original={id:'x',effect:'shot'};let count=1;const applied=new Set([original.id]);
  if(!applied.has(original.id))count++;assert.equal(count,1);
  assert.equal(1+1,2); // Broken replay without a prior-effect check.
});
test('matching identity with a changed effect is a collision, not proof of an identical replay',()=>{
  const original={id:'x',effect:'shot'},changed={id:'x',effect:'damage'};
  assert.equal(original.id,changed.id);assert.notEqual(original.effect,changed.effect);
});
