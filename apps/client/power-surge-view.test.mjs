import test from 'node:test';
import assert from 'node:assert/strict';
import {powerSurgeText} from './power-surge-view.js';

test('the reactor block names the surging channel, then the wait, then readiness',()=>{
  const at=powerSurge=>powerSurgeText({powerSurge});
  assert.deepEqual(at({channel:'defenses',remaining:2.2,cooldown:11.2}),{state:'active',channel:'defenses',text:'Shield surge +25% · 3 s'});
  assert.equal(at({channel:'defenses',remaining:0,cooldown:4.1}).text,'Surge in 5 s');
  assert.equal(at(undefined).state,'ready');
});
