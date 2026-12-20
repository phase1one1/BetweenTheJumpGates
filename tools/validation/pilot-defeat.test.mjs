import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pilotDefeatAge,pilotDefeatPhase,pilotDefeatTiming} from '../../packages/sim/pilot-defeat.mjs';

test('defeat presentation advances from alarm to critical console to wide view and the blast',()=>{
  const event={tick:120};
  for(const [tick,phase] of [[120,'alarm'],[130,'critical'],[150,'external'],[209,'external'],[210,'aftermath']]) {
    assert.equal(pilotDefeatPhase(pilotDefeatAge(event,tick)),phase);
  }
  assert.equal(pilotDefeatPhase(pilotDefeatTiming.blast), 'aftermath');
  assert.equal(pilotDefeatAge(event,110),0);
  assert.equal(pilotDefeatAge(event,120,5),.2);
});
