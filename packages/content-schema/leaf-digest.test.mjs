import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sha256BytesV1} from './leaf-digest.mjs';

test('hashes exact bytes with the accepted SHA-256 format',()=>{
  assert.equal(sha256BytesV1(new Uint8Array()),'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(sha256BytesV1(Buffer.from('abc')),'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  const parent=Buffer.from([0xff,0x61,0x62,0x63,0]);
  assert.equal(sha256BytesV1(parent.subarray(1,4)),'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(sha256BytesV1(Buffer.alloc(1_000_000,0x61)),'cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0');
  assert.notEqual(sha256BytesV1(Buffer.from('abc\n')),sha256BytesV1(Buffer.from('abc\r\n')));
});
test('rejects implicit string, array and view conversions',()=>{
  for(const input of ['abc',[97,98,99],null,undefined,new DataView(new ArrayBuffer(3)),new Uint8Array(new SharedArrayBuffer(3))])
    assert.throws(()=>sha256BytesV1(input),TypeError);
  const shadowed=new Uint8Array(new SharedArrayBuffer(3));
  Object.defineProperty(shadowed,'buffer',{value:new ArrayBuffer(3)});
  assert.throws(()=>sha256BytesV1(shadowed),TypeError);
});
