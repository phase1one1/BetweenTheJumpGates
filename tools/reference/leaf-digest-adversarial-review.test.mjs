import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {sha256BytesV1} from '../../packages/content-schema/leaf-digest.mjs';
const abc='ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';

test('rejects prototype-spoofed non-Uint8Array and plain impostor',()=>{
  const spoof=new Uint16Array([0x6261]);Object.setPrototypeOf(spoof,Uint8Array.prototype);
  assert.throws(()=>sha256BytesV1(spoof),TypeError);
  assert.throws(()=>sha256BytesV1(Object.create(Uint8Array.prototype)),TypeError);
});
test('rejects detached and out-of-bounds resizable views rather than hashing empty bytes',()=>{
  const buf=new ArrayBuffer(3),view=new Uint8Array(buf);structuredClone(buf,{transfer:[buf]});
  assert.throws(()=>sha256BytesV1(view),TypeError);
  const resize=new ArrayBuffer(4,{maxByteLength:8}),fixed=new Uint8Array(resize,2,2);resize.resize(1);
  assert.throws(()=>sha256BytesV1(fixed),TypeError);
});
test('hashes true bounded views, including in-bounds resizable and shadowed byteLength',()=>{
  const buffer=new ArrayBuffer(5,{maxByteLength:8}),all=new Uint8Array(buffer);
  all.set([0,97,98,99,0]);const view=new Uint8Array(buffer,1,3);
  Object.defineProperty(view,'byteLength',{value:0});
  assert.equal(sha256BytesV1(view),abc);
  buffer.resize(8);assert.equal(sha256BytesV1(view),abc);
});
test('shared and cross-realm inputs remain outside the accepted helper boundary',()=>{
  const shared=new Uint8Array(new SharedArrayBuffer(3));
  Object.defineProperty(shared,'buffer',{value:new ArrayBuffer(3)});
  assert.throws(()=>sha256BytesV1(shared),TypeError);
  assert.throws(()=>sha256BytesV1(runInNewContext('new Uint8Array([97,98,99])')),TypeError);
});

test('actual in-memory helper hashes an eight MiB nonuniform view with the fixed digest',()=>{
  const length=8*1024*1024;
  const backing=new Uint8Array(length+2);
  for(let i=0;i<length;i++) backing[i+1]=i%256;
  assert.equal(sha256BytesV1(backing.subarray(1,length+1)),'7d212b9c884f5c77896de960ae17cc341cda43b14d6a971f34ca29ebd4badf7f');
});
