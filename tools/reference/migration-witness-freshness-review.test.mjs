// Illustrative comparison only: these facts are not authenticated or durable.
import test from 'node:test';
import assert from 'node:assert/strict';
function matchesCurrent(proof, trustedHead){
  return proof.target===trustedHead.target&&proof.lineage===trustedHead.lineage&&proof.epoch===trustedHead.epoch&&proof.count===trustedHead.count&&proof.digest===trustedHead.digest;
}
test('an old signed-looking proof is not current when a trusted head has advanced',()=>{
  const old={target:'synthetic',lineage:'a',epoch:1,count:1,digest:'old',signed:true};
  const current={target:'synthetic',lineage:'a',epoch:2,count:2,digest:'new'};
  assert.equal(old.signed,true);assert.equal(matchesCurrent(old,current),false);
});
test('same history digest under a different target or lineage is not the same head',()=>{
  const head={target:'synthetic',lineage:'a',epoch:2,count:2,digest:'d'};
  assert.equal(matchesCurrent({...head},head),true);
  assert.equal(matchesCurrent({...head,target:'other'},head),false);
  assert.equal(matchesCurrent({...head,lineage:'b'},head),false);
});
test('rolling back both locally observed copies defeats an in-domain comparison',()=>{
  const old={target:'synthetic',lineage:'a',epoch:1,count:1,digest:'old'};
  assert.equal(matchesCurrent({...old},{...old}),true); // No independent current head supplied.
});
