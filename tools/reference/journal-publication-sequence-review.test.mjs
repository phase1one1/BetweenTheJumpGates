// Pure crash-prefix model; no real journal, outbox, PostgreSQL or network.
import test from 'node:test';
import assert from 'node:assert/strict';

function publish(log,delivery) {
  const entry=log.find(x=>x.delivery===delivery);
  if(!entry) return {ok:false};
  return {ok:true,operation:entry.operation,sequence:entry.sequence,tick:entry.tick,order:entry.order};
}
test('after campaign commit but before room mapping, final dependent publication is forbidden',()=>{
  const campaign={committed:true,operation:'op-a',sequence:9};
  const committedRoom=[];
  assert.equal(campaign.committed,true);
  assert.deepEqual(publish(committedRoom,'room-a:op-a'),{ok:false});
  const brokenPublishes=campaign.committed;assert.equal(brokenPublishes,true); // forbidden control
});
test('after mapping commit before publication, replay retains recorded tick and order',()=>{
  const committedRoom=[{delivery:'room-a:op-a',operation:'op-a',sequence:9,tick:42,order:2}];
  const recovered=JSON.parse(JSON.stringify(committedRoom));
  assert.deepEqual(publish(recovered,'room-a:op-a'),{ok:true,operation:'op-a',sequence:9,tick:42,order:2});
  assert.notEqual(publish(recovered,'room-a:op-a').tick,43);
});
test('same operation may have distinct room delivery mappings',()=>{
  const journal=[{delivery:'room-a:op-a',operation:'op-a',sequence:9,tick:42,order:2},
    {delivery:'room-b:op-a',operation:'op-a',sequence:9,tick:51,order:0}];
  assert.equal(publish(journal,'room-a:op-a').tick,42);
  assert.equal(publish(journal,'room-b:op-a').tick,51);
});
