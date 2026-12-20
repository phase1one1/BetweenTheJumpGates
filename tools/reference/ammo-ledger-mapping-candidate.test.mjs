// Two-boundary finite model; no actual database, room, crash or network.
import test from 'node:test';
import assert from 'node:assert/strict';
const init=()=>({ammo:1,shot:null,outbox:null,mapping:null});
function commitShot(s,{id,payload,commit=true}){
  if(s.shot)return s.shot.id===id&&s.shot.payload===payload?'duplicate':'conflict';
  if(s.ammo<1)return 'dry';if(!commit)return 'uncommitted';
  s.ammo--;s.shot={id,payload,tick:10};s.outbox={id,seq:1};return 'committed';
}
function commitMapping(s,{id,commit=true}){
  if(!s.outbox||s.outbox.id!==id)return 'missing';
  if(s.mapping)return s.mapping.id===id?'duplicate':'conflict';
  if(!commit)return 'uncommitted';s.mapping={id,seq:s.outbox.seq,tick:11,order:0};return 'committed';
}
const canPublish=s=>Boolean(s.shot&&s.mapping&&s.shot.id===s.mapping.id);

test('failed atomic shot boundary commits neither debit nor event',()=>{
  const s=init();assert.equal(commitShot(s,{id:'a',payload:'nose',commit:false}),'uncommitted');
  assert.deepEqual([s.ammo,s.shot,s.outbox,s.mapping],[1,null,null,null]);assert.equal(canPublish(s),false);
});
test('committed shot cannot publish before separate room mapping, including retry',()=>{
  const s=init();assert.equal(commitShot(s,{id:'a',payload:'nose'}),'committed');
  assert.equal(canPublish(s),false);assert.equal(commitShot(s,{id:'a',payload:'nose'}),'duplicate');assert.equal(s.ammo,0);
  assert.equal(commitMapping(s,{id:'a',commit:false}),'uncommitted');assert.equal(canPublish(s),false);
  assert.equal(commitMapping(s,{id:'a'}),'committed');assert.equal(canPublish(s),true);
});
test('mapping retry preserves original tick and conflicting operation cannot debit',()=>{
  const s=init();commitShot(s,{id:'a',payload:'nose'});commitMapping(s,{id:'a'});
  assert.equal(commitMapping(s,{id:'a'}),'duplicate');assert.deepEqual(s.mapping,{id:'a',seq:1,tick:11,order:0});
  assert.equal(commitShot(s,{id:'a',payload:'different'}),'conflict');assert.equal(s.ammo,0);
});
