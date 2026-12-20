// Independent review against the actual pure comparison, not admission.
import test from 'node:test';
import assert from 'node:assert/strict';
import {matchesG1Compatibility as match} from '../../packages/contracts/g1-compatibility.mjs';
const values=()=>({client:{protocolVersion:1,simVersion:'v1',simHash:'s',contentHash:'c',build:'build-a'},
  active:{protocolVersion:1,simVersion:'v1',simHash:'s',contentHash:'c',allowedBuilds:['build-a','build-b']}});

test('actual function validates all allowlist entries even after a match',()=>{
  for(const invalid of [undefined,null,1,false,{},[]]) {
    const {client,active}=values();active.allowedBuilds=['build-a',invalid];assert.equal(match(client,active),false);
  }
  const {client,active}=values();active.allowedBuilds=['build-a',,'build-b'];assert.equal(match(client,active),false);
  const inherited=['build-a',,'build-b'];Object.setPrototypeOf(inherited,Object.assign(Object.create(Array.prototype),{'1':'build-a'}));
  active.allowedBuilds=inherited;assert.equal(match(client,active),false);
});
test('overridden array methods and iterator are not used',()=>{
  const {client,active}=values(),a=active.allowedBuilds;
  for(const name of ['includes','some','every']) Object.defineProperty(a,name,{value(){throw Error('method invoked');}});
  Object.defineProperty(a,Symbol.iterator,{value(){throw Error('iterator invoked');}});
  assert.equal(match(client,active),true);
});
test('protocol value and all tuple components are strict',()=>{
  for(const v of ['1',true,0,2,1.5,null,NaN,Infinity]) {
    const {client,active}=values();client.protocolVersion=v;assert.equal(match(client,active),false);
  }
  for(const field of ['simVersion','simHash','contentHash']) {
    const {client,active}=values();active[field]=client[field].toUpperCase();assert.equal(match(client,active),false);
  }
});
test('array getters are executed: arbitrary executable objects are outside caller preconditions',()=>{
  const {client,active}=values();let invoked=0;
  Object.defineProperty(active.allowedBuilds,'0',{get(){invoked++;return 'build-a';}});
  assert.equal(match(client,active),true);assert.ok(invoked>0);
});
test('comparison alone treats equal empty opaque strings as matching, leaving validation to caller',()=>{
  const {client,active}=values();client.simHash=active.simHash='';client.build='';active.allowedBuilds=[''];
  assert.equal(match(client,active),true);
});
