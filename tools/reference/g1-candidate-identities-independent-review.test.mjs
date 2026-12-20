import test from 'node:test';
import assert from 'node:assert/strict';
import {checkCandidateBundleIdentities as check} from '../../packages/content-schema/g1-candidate-identities-draft.mjs';
test('duplicate identities fail across wrappers despite different kinds or payloads',()=>{
  const a={records:[{id:'asset.fixture.one',kind:'visual_asset'}]};
  const b={records:[{id:'asset.fixture.one',kind:'weapon'}]};
  assert.deepEqual(check([a,b]),{ok:false,code:'DUPLICATE_ID',first:'/0/records/0/id',second:'/1/records/0/id'});
});
test('helper success does not prove schema validity or bundle completeness',()=>{
  assert.deepEqual(check([{records:[{id:'weapon.fixture.one',kind:'invented'}]}]),{ok:true,count:1});
  assert.deepEqual(check([]),{ok:true,count:0});
});
test('mutating an accessor during checking defeats duplicate detection outside documented ordinary JSON boundary',()=>{
  let reads=0;const changing={get id(){reads++;return reads<=2?'asset.fixture.one':'asset.fixture.other';}};
  const bundles=[{records:[changing,{id:'asset.fixture.one'}]}];
  assert.deepEqual(check(bundles),{ok:true,count:2});assert.ok(reads>=3);
});
test('a successful check is not a snapshot and cannot bind later mutated data',()=>{
  const bundles=[{records:[{id:'asset.fixture.one'},{id:'asset.fixture.two'}]}];
  assert.equal(check(bundles).ok,true);bundles[0].records[1].id='asset.fixture.one';
  assert.equal(check(bundles).code,'DUPLICATE_ID');
});
