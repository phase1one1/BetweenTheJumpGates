// Abstract committed ownership facts, not a real atomic fence or transaction.
import test from 'node:test';
import assert from 'node:assert/strict';
function mayActivate(current,checkpoint){return current.ship===checkpoint.ship&&current.room===checkpoint.room&&current.generation===checkpoint.generation&&current.active===true;}
const source={ship:'s',room:'a',generation:1,active:true};
const destination={ship:'s',room:'b',generation:2,active:true};
test('old generation cannot activate once authority changes',()=>{
  assert.equal(mayActivate(source,source),true);
  assert.equal(mayActivate(destination,source),false);
  assert.equal(mayActivate(destination,destination),true);
});
test('source checkpoint alone resurrects the stale ship after committed transfer',()=>{
  const saved={...source},current={...destination};
  assert.equal(saved.active,true); // Broken recovery trusts this stale snapshot.
  assert.equal(mayActivate(current,saved),false);
});
test('reservation alone does not establish a new active owner',()=>{
  const reserved={ship:'s',room:'b',generation:2,active:false};
  assert.equal(mayActivate(source,reserved),false);
  assert.equal(mayActivate(reserved,reserved),false);
});
test('even same room and generation cannot activate a different ship',()=>{
  assert.equal(mayActivate(source,{...source,ship:'other'}),false);
});
