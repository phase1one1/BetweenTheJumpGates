// Illustrative scheduling arithmetic; no stream, journal, or safety controller.
import test from 'node:test';
import assert from 'node:assert/strict';
const MAX=Number.MAX_SAFE_INTEGER;
function schedule({T,nextOpen,estimate,previous,lastAdmitted}){
  if(![T,nextOpen,estimate,lastAdmitted].every(n=>Number.isSafeInteger(n)&&n>=0)||
    (previous!==null&&(!Number.isSafeInteger(previous)||previous<0)))return {kind:'invalid'};
  if(nextOpen<=T||(previous!==null&&lastAdmitted===0))return {kind:'invalid_cursor'};
  if(T>MAX-2||lastAdmitted===MAX||(previous!==null&&previous===MAX))return {kind:'fence_required'};
  const target=Math.max(nextOpen,estimate,previous===null?0:previous+1),horizon=T+2;
  return target<=horizon?{kind:'candidate',sequence:lastAdmitted+1,tick:target}:{kind:'backpressure'};
}
const base=()=>({T:100,nextOpen:101,estimate:101,previous:null,lastAdmitted:0});
test('safe boundary computes without precision loss',()=>{
  assert.deepEqual(schedule({...base(),T:MAX-2,nextOpen:MAX-1,estimate:MAX,lastAdmitted:MAX-1}),{kind:'candidate',sequence:MAX,tick:MAX});
  assert.deepEqual(schedule({...base(),T:MAX-1,nextOpen:MAX,estimate:MAX}),{kind:'fence_required'});
});
test('exhausted sequence or previous assignment cannot overflow',()=>{
  assert.deepEqual(schedule({...base(),lastAdmitted:MAX}),{kind:'fence_required'});
  assert.deepEqual(schedule({...base(),previous:MAX,lastAdmitted:1}),{kind:'fence_required'});
  assert.equal(MAX+1,MAX+2); // broken unguarded Number arithmetic loses identity
});
test('invalid numbers and future target fail without computing a new sequence',()=>{
  for(const value of [-1,NaN,Infinity,'1',MAX+1])assert.deepEqual(schedule({...base(),estimate:value}),{kind:'invalid'});
  assert.deepEqual(schedule({...base(),previous:102,lastAdmitted:1}),{kind:'backpressure'});
});
test('unsafe prior/last inputs and inconsistent cursor facts fail before scheduling',()=>{
  for(const value of [-1,0.5,NaN,Infinity,'1',MAX+1]) {
    assert.deepEqual(schedule({...base(),lastAdmitted:value}),{kind:'invalid'});
    assert.deepEqual(schedule({...base(),previous:value,lastAdmitted:1}),{kind:'invalid'});
  }
  assert.deepEqual(schedule({...base(),nextOpen:100}),{kind:'invalid_cursor'});
  assert.deepEqual(schedule({...base(),nextOpen:99}),{kind:'invalid_cursor'});
  assert.deepEqual(schedule({...base(),previous:101,lastAdmitted:0}),{kind:'invalid_cursor'});
  // An older previous assignment can be valid after its tick was committed.
  assert.deepEqual(schedule({...base(),previous:99,lastAdmitted:1}),{kind:'candidate',sequence:2,tick:101});
});
