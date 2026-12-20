// Draft shape check for already-parsed data; NOT an evaluator or authorization.
// A future caller must enforce byte limits and reject duplicate keys while parsing.
import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import { checkConditionLimits } from './condition-limits.mjs';

const schema = JSON.parse(readFileSync(new URL('./conditions.v1.schema.json', import.meta.url), 'utf8'));
// Schema decisions must not read inherited properties from a polluted prototype.
const validate = new Ajv2020({ strict: true, allErrors: false, ownProperties: true }).compile(schema);
const fields={
  all:new Set(['op','version','conditions']),any:new Set(['op','version','conditions']),
  not:new Set(['op','version','condition']),compare:new Set(['op','version','metricId','scope','operator','value']),
  hasFlag:new Set(['op','version','flagId','scope']),hasLicense:new Set(['op','version','licenseId','scope']),
  hasCargo:new Set(['op','version','itemId','scope','quantity']),
};
// The guard has checked data descriptors and a bounded tree. Snapshot only the
// schema's own fields into null-prototype nodes before AJV reads them.
function snapshot(node) {
  const output=Object.create(null),op=Object.getOwnPropertyDescriptor(node,'op').value,allowed=fields[op];
  if(!allowed) return null;
  for(const key of Object.keys(node)){
    if(!allowed.has(key)) return null;
    const value=Object.getOwnPropertyDescriptor(node,key).value;
    if(key==='conditions') {
      const children=[];
      for(let i=0;i<value.length;i++){const child=snapshot(Object.getOwnPropertyDescriptor(value,String(i)).value);if(!child)return null;children.push(child);}
      output[key]=children;
    } else if(key==='condition') {const child=snapshot(value);if(!child)return null;output[key]=child;}
    else {if(value!==null && typeof value==='object')return null;output[key]=value;}
  }
  return output;
}
export function validateDraftCondition(value) {
  const limits = checkConditionLimits(value);
  if (!limits.ok) return { ok: false, kind: 'limits', reason: limits.error };
  const safe=snapshot(value);
  if (!safe || !validate(safe)) return { ok: false, kind: 'schema' };
  return { ok: true, nodes: limits.nodes };
}
