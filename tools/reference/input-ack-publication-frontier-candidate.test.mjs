// Test-only sequential model: no DB, transport, tick, auth or outbox implementation.
import test from 'node:test';
import assert from 'node:assert/strict';
const initial=()=>({records:[],sent:0,durableFloor:0});
function processed(s,sequence,requiresMapping,outcome='ok'){
  publishable(s);
  if(!Number.isSafeInteger(sequence)||sequence!==s.records.length+1||typeof requiresMapping!=='boolean')throw Error('invalid processing');
  s.records.push({sequence,requiresMapping,mapped:!requiresMapping,outcome});
}
const durable=s=>{publishable(s);return s.records.length;};
function publishable(s){
  if(!Array.isArray(s.records))throw Error('invalid records');
  let n=0,open=true;
  for(let i=0;i<s.records.length;i++){
    const item=Object.getOwnPropertyDescriptor(s.records,String(i));
    if(!item||!Object.hasOwn(item,'value')||!item.value||typeof item.value!=='object'||Array.isArray(item.value))throw Error('invalid records');
    const seq=Object.getOwnPropertyDescriptor(item.value,'sequence'),req=Object.getOwnPropertyDescriptor(item.value,'requiresMapping'),mapped=Object.getOwnPropertyDescriptor(item.value,'mapped');
    if(!seq||!req||!mapped||![seq,req,mapped].every(d=>Object.hasOwn(d,'value'))||seq.value!==i+1||typeof req.value!=='boolean'||typeof mapped.value!=='boolean'||(!req.value&&!mapped.value))throw Error('invalid records');
    if(open&&mapped.value)n=seq.value;else open=false;
  }
  return n;
}
function verifyFloor(s){if(!Number.isSafeInteger(s.durableFloor)||s.durableFloor<0||s.durableFloor>publishable(s))throw Error('inconsistent durable frontier');}
function persistFloor(s){verifyFloor(s);s.durableFloor=publishable(s);}
function publish(s,ack){verifyFloor(s);if(!Number.isSafeInteger(s.sent)||s.sent<0||!Number.isSafeInteger(ack)||ack<s.sent||ack<s.durableFloor||ack!==publishable(s)||ack>s.durableFloor)throw Error('not publishable');s.sent=ack;}
function map(s,sequence){publishable(s);const record=s.records.find(x=>x.sequence===sequence);if(!record||!record.requiresMapping)throw Error('invalid mapping');record.mapped=true;}
function recover(s){
  verifyFloor(s); // reject malformed frontier fields before cloning their records
  const restored=structuredClone(s);restored.sent=0; // sent memory is volatile
  verifyFloor(restored);
  return restored;
}

test('durable processing may advance while an unmapped ledger dependency blocks public ack',()=>{
  const s=initial();processed(s,1,true);processed(s,2,false);
  assert.equal(durable(s),2);assert.equal(publishable(s),0);assert.throws(()=>publish(s,2));
  map(s,1);assert.equal(publishable(s),2);persistFloor(s);publish(s,2);assert.equal(s.sent,2);
});
test('committed mapping survives recovery and duplicate marking does not change frontier',()=>{
  const s=initial();processed(s,1,true);map(s,1);
  const restored=recover(s);map(restored,1);assert.equal(publishable(restored),1);
  persistFloor(restored);publish(restored,1);assert.equal(restored.sent,1);
});
test('rejected action is processed but is not a successful shot',()=>{
  const s=initial();processed(s,1,false,'dry_fire');
  assert.equal(durable(s),1);assert.equal(publishable(s),1);assert.equal(s.records[0].outcome,'dry_fire');
});
test('failed processing or mapping has no durable frontier effect',()=>{
  const durableState=initial(),tentative=recover(durableState);processed(tentative,1,true);
  assert.equal(durable(durableState),0);
  processed(durableState,1,true);const tentativeMap=recover(durableState);map(tentativeMap,1);
  assert.equal(publishable(durableState),0);
});
test('restart with lost sent-memory may emit only verified current P, never lower',()=>{
  const s=initial();processed(s,1,false);persistFloor(s);publish(s,1);
  const restored=recover(s);assert.equal(restored.sent,0);assert.equal(restored.durableFloor,1);
  assert.throws(()=>publish(restored,0),/not publishable/);publish(restored,1);assert.equal(restored.sent,1);
});
test('a durable floor ahead of recovered P fails closed; rollback of both remains undetectable',()=>{
  const s=initial();processed(s,1,false);processed(s,2,false);persistFloor(s);publish(s,2);
  const broken=structuredClone(s);broken.records.pop();assert.throws(()=>recover(broken),/inconsistent durable frontier/);
  broken.durableFloor=1;const undetectable=recover(broken);
  assert.equal(publishable(undetectable),1);assert.equal(undetectable.durableFloor,1);
});
test('a persisted floor does not prove a network send occurred',()=>{
  const s=initial();processed(s,1,false);persistFloor(s); // crash before send
  const restored=recover(s);assert.equal(restored.sent,0);publish(restored,1);assert.equal(restored.sent,1);
});
test('corrupt or missing floor metadata fails recovery, persistence and publication',()=>{
  const s=initial();processed(s,1,false);persistFloor(s);publish(s,1);
  for(const corruption of ['missing',NaN,Infinity,-1,0.5,'1',Number.MAX_SAFE_INTEGER+1]){
    const broken=structuredClone(s);
    if(corruption==='missing') delete broken.durableFloor;
    else broken.durableFloor=corruption;
    assert.throws(()=>recover(broken),/inconsistent durable frontier/);
    assert.throws(()=>persistFloor(broken),/inconsistent durable frontier/);
    assert.throws(()=>publish(broken,1),/inconsistent durable frontier/);
  }
  const corruptSent=structuredClone(s);corruptSent.sent=NaN;
  assert.throws(()=>publish(corruptSent,1),/not publishable/);
});
test('malformed recovered record sequences fail closed',()=>{
  const malformed={records:[{sequence:7,requiresMapping:false,mapped:true,outcome:'ok'}],sent:0,durableFloor:0};
  assert.throws(()=>recover(malformed),/invalid records/);
  assert.throws(()=>persistFloor(malformed),/invalid records/);assert.throws(()=>publish(malformed,7),/invalid records/);
});
test('nonboolean and inconsistent mapping metadata fails closed',()=>{
  const malformed={records:[{sequence:1,requiresMapping:true,mapped:'false',outcome:'ok'}],sent:0,durableFloor:0};
  assert.throws(()=>recover(malformed),/invalid records/);
  malformed.records[0]={sequence:1,requiresMapping:false,mapped:false};
  assert.throws(()=>recover(malformed),/invalid records/);
});
test('holes and invalid later records cannot hide behind an unmapped prefix',()=>{
  const missing=initial();missing.records=Array(1);assert.throws(()=>recover(missing),/invalid records/);
  const behind=initial();behind.records=[{sequence:1,requiresMapping:true,mapped:false},{sequence:3,requiresMapping:false,mapped:true}];
  assert.throws(()=>recover(behind),/invalid records/);
  const accessor=initial(),r={sequence:1,requiresMapping:true};let called=false;
  Object.defineProperty(r,'mapped',{get(){called=true;throw Error('must not execute');}});accessor.records=[r];
  assert.throws(()=>publishable(accessor),/invalid records/);assert.throws(()=>recover(accessor),/invalid records/);assert.equal(called,false);
});
