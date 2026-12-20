// Bounded review model for already-evaluated booleans, not an evaluator or authorization engine.
import test from 'node:test';
import assert from 'node:assert/strict';

function candidate(op, operands) {
  if (!['all','any','not'].includes(op)) return {ok:false,code:'UNKNOWN_OPERATOR'};
  if (!Array.isArray(operands)) return {ok:false,code:'INVALID_OPERANDS'};
  if ((op === 'not' && operands.length !== 1) || (op !== 'not' && operands.length === 0))
    return {ok:false,code:'INVALID_ARITY'};
  for (let i=0;i<operands.length;i++) {
    if (!Object.hasOwn(operands,i) || typeof operands[i] !== 'boolean')
      return {ok:false,code:'INVALID_BOOLEAN'};
  }
  if (op === 'not') return {ok:true,value:!operands[0]};
  if (op === 'all') return {ok:true,value:operands.every(x => x === true)};
  return {ok:true,value:operands.some(x => x === true)};
}

test('all and any match every two-input Boolean truth-table row', () => {
  const table = [[false,false,false,false],[false,true,false,true],[true,false,false,true],[true,true,true,true]];
  for (const [a,b,all,any] of table) {
    assert.deepEqual(candidate('all',[a,b]),{ok:true,value:all});
    assert.deepEqual(candidate('any',[a,b]),{ok:true,value:any});
  }
  assert.deepEqual(candidate('all',[true]),{ok:true,value:true});
  assert.deepEqual(candidate('any',[false]),{ok:true,value:false});
  assert.deepEqual(candidate('not',[true]),{ok:true,value:false});
  assert.deepEqual(candidate('not',[false]),{ok:true,value:true});
});

test('empty operands, bad arity, and unknown operator are distinct invalid outcomes', () => {
  for (const op of ['all','any','not']) assert.equal(candidate(op,[]).code,'INVALID_ARITY');
  assert.equal(candidate('not',[true,false]).code,'INVALID_ARITY');
  assert.equal(candidate('xor',[true,false]).code,'UNKNOWN_OPERATOR');
  assert.equal(candidate('all',null).code,'INVALID_OPERANDS');
});

test('all operands are validated even when a prefix decides a Boolean result', () => {
  for (const invalid of [null,undefined,0,1,'false',{},[],NaN]) {
    assert.equal(candidate('all',[false,invalid]).code,'INVALID_BOOLEAN');
    assert.equal(candidate('any',[true,invalid]).code,'INVALID_BOOLEAN');
    assert.equal(candidate('not',[invalid]).code,'INVALID_BOOLEAN');
  }
  assert.equal(candidate('any',new Array(2)).code,'INVALID_BOOLEAN');
});
