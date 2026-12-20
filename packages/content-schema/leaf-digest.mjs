import {createHash} from 'node:crypto';
import {isUint8Array} from 'node:util/types';
const backingBuffer = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(Uint8Array.prototype), 'buffer').get;
const byteLength = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(Uint8Array.prototype), 'byteLength').get;
const sharedByteLength = Object.getOwnPropertyDescriptor(SharedArrayBuffer.prototype, 'byteLength').get;

function isSharedBuffer(buffer) {
  try { Reflect.apply(sharedByteLength, buffer, []); return true; }
  catch { return false; }
}

// sha256-bytes-v1 hashes precisely the supplied in-memory bytes. File
// discovery, stable reads, canonicalization and pack hashing are separate.
export function sha256BytesV1(bytes) {
  if (!(bytes instanceof Uint8Array) || !isUint8Array(bytes) || isSharedBuffer(Reflect.apply(backingBuffer, bytes, []))) {
    throw new TypeError('Expected an unshared in-memory byte sequence');
  }
  const length=Reflect.apply(byteLength,bytes,[]);
  const snapshot=new Uint8Array(length);
  try { Uint8Array.prototype.set.call(snapshot,bytes); }
  catch { throw new TypeError('Expected an attached, in-bounds byte sequence'); }
  return createHash('sha256').update(snapshot).digest('hex');
}
