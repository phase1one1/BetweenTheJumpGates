import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkG1GroupNumberUniqueness as check} from '../../packages/content-schema/g1-group-number-uniqueness.mjs';
test('duplicate group numbers report first and conflicting source indexes',()=>{
  assert.deepEqual(check([{group:3,mountIds:['a']},{group:1,mountIds:['b']},{group:3,mountIds:['c']},{group:3,mountIds:['d']}]),{ok:false,code:'DUPLICATE_GROUP_NUMBER',number:3,firstIndex:0,index:2});
});
test('empty and partial number lists satisfy uniqueness only',()=>{
  assert.deepEqual(check([]),{ok:true});assert.deepEqual(check([{group:4,mountIds:['a']}]),{ok:true});
});
test('same mount in different groups is outside number uniqueness',()=>{
  assert.deepEqual(check([{group:1,mountIds:['a']},{group:2,mountIds:['a']}]),{ok:true});
});
