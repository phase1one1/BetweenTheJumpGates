import test from 'node:test';
import assert from 'node:assert/strict';
import {checkG1LocationOccupancy as check} from '../../packages/content-schema/g1-location-occupancy.mjs';
test('same ID in slot and mount namespaces is two locations',()=>{
  assert.deepEqual(check([{slotId:'nose',outfitId:'outfit.same.definition'},{mountId:'nose',outfitId:'outfit.same.definition'}]),{ok:true});
});
test('reused location rejects regardless of outfit definition, with both indices',()=>{
  for(const field of ['slotId','mountId'])for(const target of ['outfit.same.definition','outfit.other.definition']){
    const entries=[{[field]:'a',outfitId:'outfit.same.definition'},{[field]:'b',outfitId:target},{[field]:'a',outfitId:target}];
    assert.deepEqual(check(entries),{ok:false,code:'LOCATION_OCCUPIED',kind:field==='slotId'?'slot':'mount',id:'a',firstIndex:0,index:2});
  }
});
test('reused definitions and even repeated instance annotations are not custody checks',()=>{
  assert.deepEqual(check([{slotId:'a',outfitId:'outfit.same.definition',instance:'same'},{slotId:'b',outfitId:'outfit.same.definition',instance:'same'}]),{ok:true});
});
test('uses exact spelling, permits empty list and leaves source unchanged',()=>{
  const source=[{slotId:'a',outfitId:'outfit.test.one'},{slotId:'A',outfitId:'outfit.test.two'}],before=structuredClone(source);
  assert.deepEqual(check(source),{ok:true});assert.deepEqual(source,before);assert.deepEqual(check([]),{ok:true});
});
