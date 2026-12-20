import {test} from 'node:test';
import assert from 'node:assert/strict';
import {booleanOperation} from './boolean-operation.mjs';

test('valid Boolean operations return values without conflating false with error',()=>{
  assert.deepEqual(booleanOperation('all',[true,false]),{ok:true,value:false});
  assert.deepEqual(booleanOperation('any',[false,true]),{ok:true,value:true});
  assert.deepEqual(booleanOperation('not',[false]),{ok:true,value:true});
});
test('invalid and unknown operands fail even after a deciding prefix',()=>{
  assert.deepEqual(booleanOperation('all',[false,undefined]),{ok:false,code:'INVALID_BOOLEAN'});
  assert.deepEqual(booleanOperation('any',[true,null]),{ok:false,code:'INVALID_BOOLEAN'});
  assert.deepEqual(booleanOperation('all',[]),{ok:false,code:'INVALID_ARITY'});
  assert.deepEqual(booleanOperation('not',[true,false]),{ok:false,code:'INVALID_ARITY'});
  assert.deepEqual(booleanOperation('xor',[true]),{ok:false,code:'UNKNOWN_OPERATOR'});
  assert.deepEqual(booleanOperation('all',null),{ok:false,code:'INVALID_OPERANDS'});
  assert.deepEqual(booleanOperation('all',Array(1)),{ok:false,code:'INVALID_BOOLEAN'});
  const data=[true]; Object.defineProperty(data,0,{get(){throw Error('must not execute');}});
  assert.deepEqual(booleanOperation('all',data),{ok:false,code:'INVALID_BOOLEAN'});
});
