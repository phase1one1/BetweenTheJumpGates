// Version-only model; neither decoding nor admission is implemented.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Ajv from 'ajv';

const schema=JSON.parse(await readFile(new URL('../../packages/contracts/protocol-handshake.v1.schema.json',import.meta.url),'utf8'));
const valid=new Ajv({strict:true}).compile(schema);
const offer=protocolVersion=>({protocolVersion,kind:'handshake',payload:{clientBuild:'fixture',simVersion:'v1',simHash:'a'.repeat(64),contentHash:'b'.repeat(64)}});
const match=v=>typeof v==='number' && Number.isSafeInteger(v) && v===1;

test('only integer value one matches this candidate',()=>{
  assert.equal(match(1),true); assert.equal(valid(offer(1)),true);
  for(const v of [0,-1,2,1.5,'1',true,null,NaN,Infinity,Number.MAX_SAFE_INTEGER+1]) {
    assert.equal(match(v),false,`${String(v)}`); assert.equal(valid(offer(v)),false,`${String(v)}`);
  }
});
test('JSON numeric spelling is lost before value comparison',()=>{
  for (const text of ['1','1.0','1e0','1.0000000000000001']) {
    const parsed=JSON.parse(text);
    assert.equal(parsed,1); assert.equal(valid(offer(parsed)),true); assert.equal(match(parsed),true);
  }
});
test('version match is not authentication, build approval or input permission',()=>{
  const versionMatches=match(1), authenticated=false, allowedBuild=false, currentFence=false;
  assert.equal(versionMatches,true);
  assert.equal(versionMatches && authenticated && allowedBuild && currentFence,false);
});
