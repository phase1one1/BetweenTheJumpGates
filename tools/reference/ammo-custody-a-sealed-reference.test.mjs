// Finite model of a candidate single atomic boundary; not SQL, networking or a durable service.
import test from 'node:test';
import assert from 'node:assert/strict';
const initial=()=>({ammo:1,events:[],outbox:[],mappings:[],results:new Map(),locked:false});
function roomCallback(state){if(state.locked)throw Error('room callback under lock');}
function process(state,request,{crashAt=null}={}) {
  if(!request.sealed||request.generation!==1)return 'invalid';
  const prior=state.results.get(request.id);
  if(prior)return prior.payload===request.payload?'duplicate':'conflict';
  if(state.ammo<1)return 'dry';
  const staged={ammo:state.ammo-1,events:[...state.events,request.id],
    outbox:[...state.outbox,{id:request.id,sequence:1}],
    mappings:[...state.mappings,{id:request.id,sequence:1,tick:request.tick,order:0}],
    results:new Map(state.results)};
  staged.results.set(request.id,{payload:request.payload});
  state.locked=true;
  try {
    // This illustrative atomic store requires no room callback in its locked section.
    if(crashAt==='before')return 'crash_before';
    Object.assign(state,staged);
    if(crashAt==='after')return 'crash_after';
    return 'committed';
  } finally {state.locked=false;}
}
const request=()=>({id:'shot-a',payload:'mount-a',generation:1,tick:7,sealed:true});

test('crash before atomic boundary changes no authoritative component',()=>{
  const s=initial();assert.equal(process(s,request(),{crashAt:'before'}),'crash_before');
  assert.deepEqual([s.ammo,s.events.length,s.outbox.length,s.mappings.length,s.results.size],[1,0,0,0,0]);
  assert.equal(process(s,request()),'committed');
});
test('crash after atomic boundary preserves all components and same-id retry has no second debit',()=>{
  const s=initial();assert.equal(process(s,request(),{crashAt:'after'}),'crash_after');
  assert.deepEqual([s.ammo,s.events.length,s.outbox.length,s.mappings.length,s.results.size],[0,1,1,1,1]);
  assert.equal(process(s,request()),'duplicate');
  assert.equal(process(s,{...request(),payload:'mount-b'}),'conflict');
  assert.deepEqual([s.ammo,s.events.length,s.outbox.length,s.mappings.length],[0,1,1,1]);
});
test('unsealed or stale input cannot enter transaction; room callbacks under lock are forbidden',()=>{
  const s=initial();assert.equal(process(s,{...request(),sealed:false}),'invalid');
  assert.equal(process(s,{...request(),generation:0}),'invalid');
  assert.equal(s.ammo,1);s.locked=true;assert.throws(()=>roomCallback(s),/under lock/);s.locked=false;
  assert.doesNotThrow(()=>roomCallback(s));
});
