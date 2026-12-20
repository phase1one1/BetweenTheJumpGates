// Test-only input preparation; never connects to a database or executes SQL.
// Digest framing and parser/compiler policies are unapproved drafts. Assumes
// intact JS intrinsics and a stable ordinary in-memory input during this call.
import {isUint8Array} from 'node:util/types';
import {parseStrictJsonDraft,DRAFT_LIMITS} from '../../packages/content-schema/strict-json-draft.mjs';
import {sha256BytesV1} from '../../packages/content-schema/leaf-digest.mjs';
import {compileMigrationPlanDraft} from './migration-plan-draft.mjs';
const typed=Object.getPrototypeOf(Uint8Array.prototype);
const lengthGetter=Object.getOwnPropertyDescriptor(typed,'byteLength').get;
const bufferGetter=Object.getOwnPropertyDescriptor(typed,'buffer').get;
const sharedLengthGetter=Object.getOwnPropertyDescriptor(SharedArrayBuffer.prototype,'byteLength').get;

export function prepareMigrationInputDraft(input){
  if(!(input instanceof Uint8Array)||!isUint8Array(input))throw new TypeError('Expected unshared bytes');
  let length,buffer;
  try{length=Reflect.apply(lengthGetter,input,[]);buffer=Reflect.apply(bufferGetter,input,[]);}catch{throw new TypeError('Expected unshared bytes');}
  let shared=false;try{Reflect.apply(sharedLengthGetter,buffer,[]);shared=true;}catch{}
  if(shared)throw new TypeError('Expected unshared bytes');
  if(length>DRAFT_LIMITS.maxBytes)throw new RangeError('Input too large');
  const bytes=new Uint8Array(length);
  try{Uint8Array.prototype.set.call(bytes,input);}catch{throw new TypeError('Expected attached in-bounds bytes');}
  // Both operations read only this owned, unshared snapshot; neither receives
  // the caller's mutable view or a callback supplied by the caller.
  const document=parseStrictJsonDraft(bytes);
  const sourceDigest=sha256BytesV1(bytes);
  const plan=compileMigrationPlanDraft(document);
  return Object.freeze({sourceDigest,planDigest:plan.sha256,statements:Object.freeze([...plan.statements])});
}
