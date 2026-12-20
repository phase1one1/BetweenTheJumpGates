import test from 'node:test';
import assert from 'node:assert/strict';
import {releaseInput} from './input-release.mjs';

test('losing focus clears held and physical keys, then sends a neutral input once (CLI-1)', () => {
  const physical=new Set(['KeyW']),held=new Set(['KeyW','ArrowLeft']),calls=[];
  const clearHeld=()=>{held.clear();calls.push('clearHeld');};
  releaseInput({physical,clearHeld,release:()=>calls.push('release'),send:()=>calls.push('send:'+held.size)});
  assert.equal(physical.size,0);
  assert.equal(held.size,0);
  assert.deepEqual(calls,['release','clearHeld','send:0'],'the neutral state is sent after the keys are gone');
});
