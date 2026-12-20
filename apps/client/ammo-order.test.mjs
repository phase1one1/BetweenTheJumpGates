import test from 'node:test';
import assert from 'node:assert/strict';
import {ammoOrderDefault} from './ammo-order.mjs';

test('full free capacity when the pilot can pay for it',()=>{
  assert.deepEqual(ammoOrderDefault({free:32,unitPrice:2,credits:500}),{quantity:32,max:32});
  assert.deepEqual(ammoOrderDefault({free:32,unitPrice:2,credits:64}),{quantity:32,max:32});
});
test('defaults to what the pilot can afford, and max matches',()=>{
  assert.deepEqual(ammoOrderDefault({free:32,unitPrice:2,credits:20}),{quantity:10,max:10});
  assert.deepEqual(ammoOrderDefault({free:32,unitPrice:2,credits:21}),{quantity:10,max:10});
  assert.deepEqual(ammoOrderDefault({free:10,unitPrice:15,credits:44}),{quantity:2,max:2});
});
test('zero when not even one round is affordable',()=>{
  const result=ammoOrderDefault({free:32,unitPrice:2,credits:1});
  assert.equal(result.quantity,0);assert.equal(result.reason,'Not enough credits for one round');
  assert.equal(ammoOrderDefault({free:5,unitPrice:4,credits:0}).quantity,0);
});
test('test mode (free rounds) keeps the full capacity even with no credits',()=>{
  assert.deepEqual(ammoOrderDefault({free:32,unitPrice:0,credits:0}),{quantity:32,max:32});
});
