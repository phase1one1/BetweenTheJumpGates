// Adversarial topology-only examples; no Markab service or authorization code.
import test from 'node:test';
import assert from 'node:assert/strict';
import {assessQuarantineTopology as assess} from '../validation/markab-quarantine-review.mjs';

test('an initially disconnected component is not reported as newly disconnected',()=>{
  const result=assess([1,2,3,4],[[1,2],[3,4]],1,2);
  assert.deepEqual(result,{baselineReachable:2,quarantinedInitiallyReachable:true,otherNewlyUnreachable:[]});
  assert.notEqual(result.baselineReachable,4); // empty delta is not baseline connectivity
});
test('quarantined node that was already unreachable is explicitly reported',()=>{
  const result=assess([1,2,3],[[1,2]],1,3);
  assert.equal(result.quarantinedInitiallyReachable,false);assert.deepEqual(result.otherNewlyUnreachable,[]);
});
test('topology model accepts integer aliases outside launch roster domain',()=>{
  const result=assess([1,2,41],[[1,2],[2,41]],1,2);
  assert.deepEqual(result.otherNewlyUnreachable,[41]);
});
test('edge order and endpoint order do not change reachability result',()=>{
  const a=assess([1,2,3,4],[[1,2],[2,3],[3,4],[1,4]],1,2);
  const b=assess([4,3,2,1],[[4,1],[4,3],[3,2],[2,1]],1,2);
  assert.deepEqual(a,b);
});
