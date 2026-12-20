// Pure serialized custody model; no actual ledger, journal or server.
import test from 'node:test';
import assert from 'node:assert/strict';
const state=()=>({reserve:1,mag:0,spent:0,generation:1,seen:new Set()});
const total=s=>s.reserve+s.mag+s.spent;
function reload(s,id,generation,commit=true){
  if(generation!==s.generation||s.seen.has(id)||s.reserve<1)return false;
  if(!commit)return false;
  s.reserve--;s.mag++;s.seen.add(id);return true;
}
function shot(s,id,generation,commit=true){
  if(generation!==s.generation||s.seen.has(id)||s.mag<1)return false;
  if(!commit)return false;
  s.mag--;s.spent++;s.seen.add(id);return true;
}
test('reload, duplicate retry and shot conserve one physical round',()=>{
  const s=state();assert.equal(reload(s,'reload-a',1),true);assert.equal(reload(s,'reload-a',1),false);
  assert.equal(shot(s,'shot-a',1),true);assert.equal(shot(s,'shot-a',1),false);
  assert.deepEqual([s.reserve,s.mag,s.spent,total(s)],[0,0,1,1]);
});
test('uncommitted reload/shot and stale generation mutate nothing',()=>{
  const s=state();assert.equal(reload(s,'r',1,false),false);assert.equal(total(s),1);assert.equal(s.seen.size,0);
  assert.equal(reload(s,'r',1),true);s.generation=2;
  assert.equal(shot(s,'old-shot',1),false);assert.equal(shot(s,'shot',2,false),false);
  assert.deepEqual([s.reserve,s.mag,s.spent,total(s)],[0,1,0,1]);
});
test('separate uncoordinated room and campaign counters can duplicate custody',()=>{
  const campaignReserve=1,roomMagazine=1; // broken reload increased magazine without reserve debit
  assert.equal(campaignReserve+roomMagazine,2);
});
