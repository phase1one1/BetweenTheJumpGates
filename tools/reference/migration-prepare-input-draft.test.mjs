import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {prepareMigrationInputDraft as prepare} from './migration-prepare-input-draft.mjs';
const source='{"version":1,"operations":[{"kind":"create_table","table":"fixture_a","columns":[{"name":"value","type":"integer","nullable":false}]}]}';
const enc=new TextEncoder(),sha=b=>createHash('sha256').update(b).digest('hex');
test('hashes exactly the selected view, and captures output before later mutations',()=>{
  const input=enc.encode(`X${source}Y`),view=input.subarray(1,-1),before=Buffer.from(view),result=prepare(view);
  assert.equal(result.sourceDigest,sha(before));assert.equal(result.statements.length,1);
  input.fill(0);assert.equal(result.sourceDigest,sha(before));assert.throws(()=>result.statements.push('x'),TypeError);
});
test('different source bytes may compile to the same plan',()=>{
  const a=prepare(enc.encode(source)),b=prepare(enc.encode(` ${source}\n`));
  assert.notEqual(a.sourceDigest,b.sourceDigest);assert.equal(a.planDigest,b.planDigest);
});
test('strict parse and compiler reject malformed or unsupported source',()=>{
  assert.throws(()=>prepare(enc.encode(source.replace('"version":1','"version":0,"version":1'))),/duplicate_key/);
  assert.throws(()=>prepare(Uint8Array.of(0xff)),/invalid_utf8/);
  assert.throws(()=>prepare(enc.encode(source.replace('create_table','drop_table'))),/Unsupported/);
  assert.throws(()=>prepare(new Uint8Array(1_048_577)),/too large/);
});
test('rejects spoofed, shared and detached byte views',()=>{
  assert.throws(()=>prepare(Object.create(Uint8Array.prototype)),TypeError);
  assert.throws(()=>prepare(new Uint8Array(new SharedArrayBuffer(4))),TypeError);
  const detached=new Uint8Array(enc.encode(source));structuredClone(detached.buffer,{transfer:[detached.buffer]});assert.throws(()=>prepare(detached),TypeError);
});
test('own buffer and length getters cannot substitute a different input',()=>{
  const view=enc.encode(source);
  Object.defineProperties(view,{buffer:{get(){throw Error('accessed buffer');}},byteLength:{get(){throw Error('accessed length');}}});
  assert.equal(prepare(view).sourceDigest,sha(enc.encode(source)));
});
test('valid in-bounds resizable view is captured; out-of-bounds view fails',()=>{
  const encoded=enc.encode(source),buffer=new ArrayBuffer(encoded.length,{maxByteLength:encoded.length+8});
  if(typeof buffer.resize!=='function')return;
  const view=new Uint8Array(buffer,0,encoded.length);view.set(encoded);const result=prepare(view);
  assert.equal(result.sourceDigest,sha(encoded));buffer.resize(0);assert.throws(()=>prepare(view),TypeError);
});
