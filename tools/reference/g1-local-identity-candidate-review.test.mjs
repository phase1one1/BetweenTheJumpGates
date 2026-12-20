// Review-only model over prevalidated, immutable location and assignment tuples.
import test from 'node:test';
import assert from 'node:assert/strict';
function verify(hull, assignments){
  const sets={slot:new Set(),mount:new Set()};
  for(const kind of ['slot','mount']) for(const id of hull[kind]){
    if(sets[kind].has(id))return 'DUPLICATE_LOCATION';sets[kind].add(id);
  }
  const used={slot:new Set(),mount:new Set()};
  for(const {kind,id} of assignments){
    if(!Object.hasOwn(sets,kind))return 'INVALID_NAMESPACE';
    if(!sets[kind].has(id))return 'MISSING_LOCATION';
    if(used[kind].has(id))return 'OCCUPIED';used[kind].add(id);
  }
  return 'OK';
}
test('duplicate location invalidates hull even when unassigned or conflicting declarations are reversed',()=>{
  for(const slot of [['a','b','a'],['a','a','b']]) assert.equal(verify({slot,mount:[]},[]),'DUPLICATE_LOCATION');
});
test('occupancy is scoped by namespace and by the currently validated loadout',()=>{
  const h={slot:['a'],mount:['a']};
  assert.equal(verify(h,[{kind:'slot',id:'a'},{kind:'mount',id:'a'}]),'OK');
  for(const kind of ['slot','mount'])assert.equal(verify(h,[{kind,id:'a'},{kind,id:'a'}]),'OCCUPIED');
  assert.equal(verify(h,[{kind:'slot',id:'a'}]),'OK');assert.equal(verify(h,[{kind:'slot',id:'a'}]),'OK');
});
test('locations exist only on the selected hull, and namespace never falls back',()=>{
  assert.equal(verify({slot:['a'],mount:[]},[{kind:'mount',id:'a'}]),'MISSING_LOCATION');
  assert.equal(verify({slot:['b'],mount:[]},[{kind:'slot',id:'a'}]),'MISSING_LOCATION');
  assert.equal(verify({slot:['a'],mount:[]},[{kind:'unknown',id:'a'}]),'INVALID_NAMESPACE');
});
