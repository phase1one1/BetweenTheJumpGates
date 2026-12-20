// Sequential reward-key model: no DB, actual loot, story state or authorization.
import test from 'node:test';
import assert from 'node:assert/strict';
const key=(...parts)=>JSON.stringify(parts); // synthetic model only, not approved encoding
const state=()=>({ordinary:new Set(),first:new Set()});
function claim(s,x,{commit=true}={}){
  const o=key(x.campaign,x.run,x.character,x.kind,x.slot);
  const f=key(x.campaign,x.character,x.step,x.firstReward);
  const ordinaryNew=!s.ordinary.has(o),firstNew=ordinaryNew&&x.storyEligible&&!s.first.has(f);
  if(!commit)return {ordinary:false,first:false};
  if(ordinaryNew)s.ordinary.add(o);if(firstNew)s.first.add(f);
  return {ordinary:ordinaryNew,first:firstNew};
}
const request=(run='run-a')=>({campaign:'camp-a',run,character:'pilot-a',kind:'loot',slot:0,step:'step-a',firstReward:'first-a',storyEligible:true});

test('two successful runs each grant ordinary once but only one first-completion grant',()=>{
  const s=state();assert.deepEqual(claim(s,request('run-a')),{ordinary:true,first:true});
  assert.deepEqual(claim(s,request('run-b')),{ordinary:true,first:false});
  assert.deepEqual(claim(s,request('run-a')),{ordinary:false,first:false});
});
test('distinct drop slots and characters remain separate identities',()=>{
  const s=state(),a=request();claim(s,a);
  assert.deepEqual(claim(s,{...a,slot:1}),{ordinary:true,first:false});
  assert.deepEqual(claim(s,{...a,character:'pilot-b'}),{ordinary:true,first:true});
});
test('superseded story does not erase ordinary; failed commit changes neither key',()=>{
  const s=state(),a={...request(),storyEligible:false};
  assert.deepEqual(claim(s,a,{commit:false}),{ordinary:false,first:false});
  assert.equal(s.ordinary.size,0);assert.equal(s.first.size,0);
  assert.deepEqual(claim(s,a),{ordinary:true,first:false});
  assert.deepEqual(claim(s,{...a,storyEligible:true}),{ordinary:false,first:false});
});
