import {test} from 'node:test';
import assert from 'node:assert/strict';
import {matchesG1Compatibility} from './g1-compatibility.mjs';

const client={protocolVersion:1,simVersion:'v1',simHash:'sim',contentHash:'content',build:'build-a'};
const active={protocolVersion:1,simVersion:'v1',simHash:'sim',contentHash:'content',allowedBuilds:['build-a','build-b']};
test('requires each exact comparison and server build membership',()=>{
  assert.equal(matchesG1Compatibility(client,active),true);
  for(const field of ['simVersion','simHash','contentHash','build']) assert.equal(matchesG1Compatibility({...client,[field]:'different'},active),false);
  assert.equal(matchesG1Compatibility({...client,protocolVersion:'1'},active),false);
  assert.equal(matchesG1Compatibility(client,{...active,allowedBuilds:[]}),false);
  assert.equal(matchesG1Compatibility(client,{...active,allowedBuilds:['build-a',,]}),false);
});
