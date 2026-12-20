// Limited schema-derived review; not a pack compiler, registry approval or auth.
import {readFileSync} from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
const ajv=new Ajv2020({strict:true,allErrors:false,ownProperties:true});
ajv.addSchema(JSON.parse(readFileSync(new URL('../../packages/content-schema/content-id.v1.schema.json',import.meta.url),'utf8')));
const validate=ajv.compile(JSON.parse(readFileSync(new URL('../../packages/content-schema/g1-records.v0.schema.json',import.meta.url),'utf8')));
const kinds=Object.freeze({hull:'hull',reactor:'outfit',drive:'outfit',loadout:'loadout'});
// Only bounded, trusted JSON-derived values and intact JS intrinsics are supported.
export function deriveDraftIdentity(record){
  if(!record || typeof record!=='object' || Array.isArray(record) || !Object.hasOwn(record,'recordType')) return {ok:false,code:'UNSUPPORTED_OR_INVALID'};
  const type=record.recordType;
  if(typeof type!=='string' || !Object.hasOwn(kinds,type) || !validate(record)) return {ok:false,code:'UNSUPPORTED_OR_INVALID'};
  return {ok:true,id:record.id,category:kinds[type]};
}
