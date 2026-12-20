// Local model, not network admission. Inputs are assumed materialized JSON data.
import test from 'node:test';
import assert from 'node:assert/strict';

const string = value => typeof value === 'string' && value.length > 0 && value.length <= 64;
const tuple = value => Array.isArray(value) && value.length === 3 && Array.from(value).every(string);
const buildList = value => Array.isArray(value) && value.length <= 8 && Array.from(value).every(string);
function compare(offer,server) {
  if (!Number.isSafeInteger(offer.protocol) || !Number.isSafeInteger(server.protocol) ||
      !string(offer.build) || !tuple(offer.tuple) || !tuple(server.tuple) || !buildList(server.allowedBuilds))
    return {kind:'invalid'};
  const protocolMatch=offer.protocol === 1 && server.protocol === 1;
  const tupleMatch=offer.tuple.every((value,index)=>value === server.tuple[index]);
  const buildMatch=server.allowedBuilds.includes(offer.build);
  return {kind: protocolMatch && tupleMatch && buildMatch ? 'match' : 'mismatch'};
}
const input=()=>({offer:{protocol:1,build:'build-a',tuple:['sim-v1','sim-hash-a','content-hash-a']},
  server:{protocol:1,allowedBuilds:['build-a','build-b'],tuple:['sim-v1','sim-hash-a','content-hash-a']}});

test('matching components and multiple server-approved builds',()=>{
  const {offer,server}=input();assert.deepEqual(compare(offer,server),{kind:'match'});
  offer.build='build-b';assert.deepEqual(compare(offer,server),{kind:'match'});
});
test('each field mismatch or empty allowlist refuses comparison match',()=>{
  for (let i=0;i<3;i++){const {offer,server}=input();offer.tuple[i]+='-different';assert.deepEqual(compare(offer,server),{kind:'mismatch'});}
  for (const build of ['BUILD-A',' build-a','build-other']) {const {offer,server}=input();offer.build=build;assert.deepEqual(compare(offer,server),{kind:'mismatch'});}
  const x=input();x.server.allowedBuilds=[];assert.deepEqual(compare(x.offer,x.server),{kind:'mismatch'});
});
test('invalid primitives and candidate capacity fail distinctly from mismatch',()=>{
  for(const v of ['1',null,1.5,NaN,Number.MAX_SAFE_INTEGER+1]){const x=input();x.offer.protocol=v;assert.deepEqual(compare(x.offer,x.server),{kind:'invalid'});}
  for(const v of [0,2]){const x=input();x.offer.protocol=v;assert.deepEqual(compare(x.offer,x.server),{kind:'mismatch'});}
  const x=input();x.server.allowedBuilds=Array(9).fill('build-a');assert.deepEqual(compare(x.offer,x.server),{kind:'invalid'});
  const sparse=input();sparse.offer.tuple=Array(3);assert.deepEqual(compare(sparse.offer,sparse.server),{kind:'invalid'});
});
test('pure match does not establish authentication or current-generation binding',()=>{
  const x=input();const result=compare(x.offer,x.server);assert.equal(result.kind,'match');
  const authenticated=false, bindingGeneration=2, activeGeneration=3;
  assert.equal(result.kind==='match' && authenticated && bindingGeneration===activeGeneration,false);
});
