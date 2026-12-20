// In-memory candidate invariant only; no journal, database, server or gameplay.
import test from 'node:test';
import assert from 'node:assert/strict';
const initial=(ammo=1)=>({ammo,outcomes:new Map(),shots:0});
function submit(s,{id,payload,commit=true}) {
  const old=s.outcomes.get(id);
  if(old)return old.payload===payload?{result:old.result,duplicate:true}:{result:'conflict'};
  const result=s.ammo>0?'shot':'dry';
  if(!commit)return {result:'uncommitted'};
  s.outcomes.set(id,{payload,result});
  if(result==='shot'){s.ammo--;s.shots++;}
  return {result,duplicate:false};
}
test('one round produces one shot and exact retry returns committed outcome',()=>{
  const s=initial(1),a={id:'action-a',payload:'mount-a'};
  assert.deepEqual(submit(s,a),{result:'shot',duplicate:false});
  assert.deepEqual(submit(s,a),{result:'shot',duplicate:true});
  assert.equal(s.ammo,0);assert.equal(s.shots,1);
});
test('same identity with changed request conflicts and dry fire does not create a shot',()=>{
  const s=initial(1);submit(s,{id:'a',payload:'mount-a'});
  assert.equal(submit(s,{id:'a',payload:'mount-b'}).result,'conflict');
  assert.equal(submit(s,{id:'b',payload:'mount-a'}).result,'dry');
  assert.equal(s.ammo,0);assert.equal(s.shots,1);
});
test('failed tick commits neither round decrement nor event nor dedup record',()=>{
  const s=initial(1),a={id:'a',payload:'mount-a'};
  assert.equal(submit(s,{...a,commit:false}).result,'uncommitted');
  assert.equal(s.ammo,1);assert.equal(s.shots,0);assert.equal(s.outcomes.size,0);
  assert.equal(submit(s,a).result,'shot');assert.equal(s.ammo,0);
});
