// Review model of two provisional fit fields; no compiler or gameplay implementation.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const root=new URL('../../',import.meta.url);
const read=async p=>JSON.parse(await readFile(new URL(p,root),'utf8'));
const hull=await read('content/fixtures/g1/ship.meridian.json');
const candidates=await read('content/fixtures/g1-candidates/records.draft.json');
const fit=(locationKind,maxSize,outfitKind,size)=>{
  if(!['utility','fixed_weapon'].includes(locationKind)||!['utility','fixed_weapon'].includes(outfitKind)||
    !Number.isSafeInteger(maxSize)||maxSize<1||!Number.isSafeInteger(size)||size<1)return {ok:false,reason:'INVALID'};
  if(locationKind!==outfitKind)return {ok:false,reason:'WRONG_KIND'};
  return size<=maxSize?{ok:true}:{ok:false,reason:'OVERSIZE'};
};
test('review fixture scanner and pulse satisfy only proposed kind and size checks',()=>{
  const scanner=candidates.records.find(x=>x.id==='outfit.human.cargo_scanner');
  const pulse=candidates.records.find(x=>x.id==='outfit.human.light_pulse_cannon');
  const slot=hull.slots.find(x=>x.id==='utility_a'), mount=hull.mounts.find(x=>x.id==='nose_a');
  assert.deepEqual(fit(slot.kind,slot.maxSize,scanner.kind,scanner.size),{ok:true});
  assert.deepEqual(fit(mount.kind,mount.maxSize,pulse.kind,pulse.size),{ok:true});
  assert.equal(pulse.busAndRecoil,'unresolved');assert.equal(pulse.fitAndClearance,'unresolved');
});
test('equal size allowed, oversized and kind mismatch rejected independently',()=>{
  assert.deepEqual(fit('utility',1,'utility',1),{ok:true});
  assert.deepEqual(fit('utility',1,'utility',2),{ok:false,reason:'OVERSIZE'});
  assert.deepEqual(fit('utility',1,'fixed_weapon',1),{ok:false,reason:'WRONG_KIND'});
});
test('nonpositive fractional unsafe or unknown values are invalid, never rounded',()=>{
  for(const n of [0,-1,0.5,NaN,Infinity,Number.MAX_SAFE_INTEGER+1])assert.equal(fit('utility',1,'utility',n).reason,'INVALID');
  assert.equal(fit('unknown',1,'utility',1).reason,'INVALID');
});
