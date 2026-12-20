import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluate} from './aim-assist-eval.mjs';

// A quick sanity run of the aim-assist evaluation harness (the full 20-seed tables are made by tools/reports/aim-assist-tuning.mjs and
// recorded in docs/reviews/aim-assist-tuning.md). White Star pulse cannons against a Starfury: real combat, real controls.
const run=(aimer,assist,seeds=6)=>evaluate({scenario:'whitestar-pulse-fighter',aimer,assist,seeds});

test('the harness is deterministic per seed and a perfect aimer out-shoots a 6 degree aimer',()=>{
  const a=run('six',false,3),b=run('six',false,3);
  assert.deepEqual(a.runs,b.runs,'same seeds, same fights');
  assert.ok(run('perfect',false).hitRate>run('six',false).hitRate*1.5,'perfect aim hits far more often than a 6 degree aimer');
});

test('assist never hurts a 4 degree aimer and cannot lift it to a perfect aimer',()=>{
  // The assist is subtle (owner direction 2026-11-27): a 4 degree aimer is mostly outside the 1.25 degree lead marker, so little changes.
  const off=run('four',false,8),on=run('four',true,8),perfect=run('perfect',false,8);
  assert.ok(on.hitRate>=off.hitRate-.01,`assist does not lower the hit rate (${off.hitRate.toFixed(2)} -> ${on.hitRate.toFixed(2)})`);
  assert.ok(on.hitRate<perfect.hitRate,'still below the perfect aimer without assist');
  assert.ok(on.win===1&&off.win===1,'this fight is an easy win either way');
});
