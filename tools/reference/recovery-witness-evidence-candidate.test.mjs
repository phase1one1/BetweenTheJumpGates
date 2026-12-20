// Illustrative finite cases; booleans are assumed evidence inputs, not a verifier.
import {test} from 'node:test';
import assert from 'node:assert/strict';
function supportsClaim({present,verified,current,sameScope,matches}) {
  return present && verified && current && sameScope && matches;
}
test('missing, unverified, stale, differently scoped or conflicting evidence does not establish a claim',()=>{
  const good={present:true,verified:true,current:true,sameScope:true,matches:true};
  for(const field of Object.keys(good)) assert.equal(supportsClaim({...good,[field]:false}),false,field);
  assert.equal(supportsClaim(good),true);
});
test('matching old frontier does not exclude a known later committed frontier',()=>{
  const archiveFrontier=10,oldWitnessFrontier=10,knownCommittedFrontier=11;
  assert.equal(archiveFrontier,oldWitnessFrontier);
  assert.ok(knownCommittedFrontier>archiveFrontier);
  // Whether replay or another source reconciles 11 is outside this model.
});
