// Test-only comparison of synthetic claims; never authenticates or connects.
import test from 'node:test';
import assert from 'node:assert/strict';
const expected=Object.freeze({database:'b5fixture',role:'b5executor',serverVersion:'170012',marker:'fixture_marker',schemaOwner:'pg_database_owner',superuser:false,createDb:false,createRole:false,inherit:false,membershipCount:0,databaseCreate:false,databaseTemporary:false,schemaCreate:true,eventTriggerCount:0,unexpectedExtensionCount:0,targetExists:false});
const keys=Object.keys(expected);
function compareClaims(claims){
  if(!claims||typeof claims!=='object'||Array.isArray(claims)||Object.keys(claims).length!==keys.length)return 'REJECT';
  return keys.every(k=>Object.hasOwn(claims,k)&&claims[k]===expected[k])?'MATCH_UNTRUSTED':'REJECT';
}
test('complete fixed fixture claims compare but are not authenticated',()=>{
  assert.equal(compareClaims({...expected}),'MATCH_UNTRUSTED');
  const forged={...expected};assert.equal(compareClaims(forged),'MATCH_UNTRUSTED');
});
test('wrong target, marker, role, version or catalog state rejects',()=>{
  for(const changed of [{database:'b5_dev'},{marker:'old_marker'},{role:'b5bootstrap'},{serverVersion:'160000'},{schemaOwner:'untrusted'},{eventTriggerCount:1},{unexpectedExtensionCount:1},{targetExists:true}])
    assert.equal(compareClaims({...expected,...changed}),'REJECT');
});
test('unsafe role/privilege claims, missing fields and coercions reject',()=>{
  for(const changed of [{superuser:true},{createDb:true},{createRole:true},{inherit:true},{membershipCount:1},{databaseCreate:true},{databaseTemporary:true},{schemaCreate:false},{eventTriggerCount:'0'},{targetExists:null},{extra:true}])
    assert.equal(compareClaims({...expected,...changed}),'REJECT');
  const missing={...expected};delete missing.marker;assert.equal(compareClaims(missing),'REJECT');
});
test('comparison must be repeated after lock if target facts change',()=>{
  const before={...expected},after={...before,targetExists:true};
  assert.equal(compareClaims(before),'MATCH_UNTRUSTED');assert.equal(compareClaims(after),'REJECT');
});
