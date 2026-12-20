// Pure in-memory identity/type review model; not a compiler or registry implementation.
import test from 'node:test';
import assert from 'node:assert/strict';

function index(records) {
  const map=new Map();
  for(const record of records) {
    if(map.has(record.id)) return {ok:false,reason:'DUPLICATE_ID'};
    map.set(record.id,record);
  }
  return {ok:true,map};
}
function resolve(built,id,kind) {
  if(!built.ok) return {ok:false,reason:'INVALID_REGISTRY'};
  const record=built.map.get(id);
  if(!record) return {ok:false,reason:'MISSING'};
  if(record.kind!==kind) return {ok:false,reason:'WRONG_KIND'};
  return {ok:true,id:record.id};
}
const records=()=>[{id:'asset.fixture.ship',kind:'visual_asset',ready:false},{id:'collision.fixture.ship',kind:'collision',ready:false}];

test('matching exact registered ID and expected kind yields only identity resolution',()=>{
  const table=index(records());
  assert.deepEqual(resolve(table,'asset.fixture.ship','visual_asset'),{ok:true,id:'asset.fixture.ship'});
  assert.equal(table.map.get('asset.fixture.ship').ready,false); // no readiness inference
});
test('missing and wrong kind are distinct and aliases are not inferred',()=>{
  const table=index(records());
  assert.deepEqual(resolve(table,'asset.fixture.missing','visual_asset'),{ok:false,reason:'MISSING'});
  assert.deepEqual(resolve(table,'asset.fixture.ship','collision'),{ok:false,reason:'WRONG_KIND'});
  assert.deepEqual(resolve(table,'ASSET.fixture.ship','visual_asset'),{ok:false,reason:'MISSING'});
});
test('duplicate IDs invalidate registry even when types differ or records are identical',()=>{
  for(const duplicate of [{id:'asset.fixture.ship',kind:'collision'},{...records()[0]}]) {
    const table=index([...records(),duplicate]);assert.deepEqual(table,{ok:false,reason:'DUPLICATE_ID'});
    assert.deepEqual(resolve(table,'asset.fixture.ship','visual_asset'),{ok:false,reason:'INVALID_REGISTRY'});
  }
});
