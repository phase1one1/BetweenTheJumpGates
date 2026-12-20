// Test-only candidate, not an approved migration identity or DB interface.
import {createHash} from 'node:crypto';
const DOMAIN='b5.migration-identity.draft.v1';
const keys=['id','sourceDigest','planDigest','compiler'];
const ID=/^(?!0000)[0-9]{4}_[a-z][a-z0-9_]{0,31}(?![\s\S])/;
const HASH=/^[0-9a-f]{64}(?![\s\S])/;
// Bounded ordinary JSON-shaped data only; intact JS intrinsics assumed.
export function migrationIdentityDigestDraft(record){
  if(!record||typeof record!=='object'||Array.isArray(record)||![Object.prototype,null].includes(Object.getPrototypeOf(record)))throw new TypeError('Invalid identity');
  const own=Reflect.ownKeys(record);if(own.length!==keys.length||own.some(k=>typeof k!=='string'||!keys.includes(k)))throw new TypeError('Invalid identity');
  const values=keys.map(k=>{const d=Object.getOwnPropertyDescriptor(record,k);if(!d||!Object.hasOwn(d,'value')||typeof d.value!=='string')throw new TypeError('Invalid identity');return d.value;});
  if(!ID.test(values[0])||!HASH.test(values[1])||!HASH.test(values[2])||values[3]!=='migration-plan-draft-v1')throw new TypeError('Invalid identity');
  const parts=[Buffer.from(DOMAIN+'\0','ascii')];
  for(const value of values){const bytes=Buffer.from(value,'utf8'),length=Buffer.alloc(4);length.writeUInt32BE(bytes.length);parts.push(length,bytes);}
  return createHash('sha256').update(Buffer.concat(parts)).digest('hex');
}
