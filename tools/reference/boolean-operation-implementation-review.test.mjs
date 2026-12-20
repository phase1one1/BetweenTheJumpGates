// Independent tests of the actual pure operation; no auth or AST claims.
import test from 'node:test';
import assert from 'node:assert/strict';
import {booleanOperation as apply} from '../../packages/content-schema/boolean-operation.mjs';

test('implementation matches independent truth-table counts for all binary triples', () => {
  for (let mask=0;mask<8;mask++) {
    const bits = [Boolean(mask & 1),Boolean(mask & 2),Boolean(mask & 4)];
    assert.deepEqual(apply('all',bits),{ok:true,value:mask===7});
    assert.deepEqual(apply('any',bits),{ok:true,value:mask!==0});
  }
  assert.deepEqual(apply('not',[false]),{ok:true,value:true});
  assert.deepEqual(apply('not',[true]),{ok:true,value:false});
});

test('reject late invalid values, sparse indices and inherited elements', () => {
  for (const x of [undefined,null,0,1,'false',{},[],NaN]) {
    assert.deepEqual(apply('all',[false,true,x]),{ok:false,code:'INVALID_BOOLEAN'});
    assert.deepEqual(apply('any',[true,false,x]),{ok:false,code:'INVALID_BOOLEAN'});
  }
  const sparse = [false,,true];
  assert.deepEqual(apply('all',sparse),{ok:false,code:'INVALID_BOOLEAN'});
  const inherited = [true,,true];
  Object.setPrototypeOf(inherited,Object.assign(Object.create(Array.prototype),{'1':true}));
  assert.deepEqual(apply('all',inherited),{ok:false,code:'INVALID_BOOLEAN'});
});

test('indexed accessors are rejected without execution, even after decisive prefix', () => {
  for (const [op,prefix] of [['all',false],['any',true]]) {
    let called = 0; const a=[prefix,true];
    Object.defineProperty(a,'1',{get(){ called++; throw Error('executed'); }});
    assert.deepEqual(apply(op,a),{ok:false,code:'INVALID_BOOLEAN'});
    assert.equal(called,0);
  }
});

test('extra array properties are ignored and do not execute accessor', () => {
  let called = 0; const a=[true];
  Object.defineProperty(a,'extra',{get(){called++; throw Error('executed');}});
  assert.deepEqual(apply('all',a),{ok:true,value:true});
  assert.equal(called,0);
});

test('error categories distinguish container, arity, operator and invalid Boolean', () => {
  for (const [op,args,code] of [['xor',[true],'UNKNOWN_OPERATOR'],['all',null,'INVALID_OPERANDS'],
    ['all',[],'INVALID_ARITY'],['not',[true,false],'INVALID_ARITY'],['not',[null],'INVALID_BOOLEAN']]) {
    const result=apply(op,args); assert.equal(result.code,code); assert.equal(Object.hasOwn(result,'value'),false);
  }
});
