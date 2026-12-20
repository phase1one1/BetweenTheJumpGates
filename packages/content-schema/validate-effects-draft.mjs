// Shape check only; never execute or authorize these effects from this result.
import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import { checkEffectLimits } from './effect-limits.mjs';
const schema = JSON.parse(readFileSync(new URL('./effects.v1.schema.json', import.meta.url), 'utf8'));
const validate = new Ajv2020({ strict: true, allErrors: false, ownProperties: true }).compile(schema);
// This draft grammar currently contains only scalar effect fields. Copy own,
// guarded data properties to null-prototype nodes before AJV examines oneOf.
function scalarSnapshot(effect) {
  const result=Object.create(null);
  for(const key of Object.keys(effect)) {
    const value=Object.getOwnPropertyDescriptor(effect,key).value;
    if(value!==null && typeof value==='object') return null;
    result[key]=value;
  }
  return result;
}
export function validateDraftEffects(effects) {
  const bounded = checkEffectLimits(effects);
  if (!bounded.ok) return { ok: false, kind: 'limits', reason: bounded.error };
  for (let i = 0; i < effects.length; i++) {
    const safe=scalarSnapshot(effects[i]);
    if (!safe || !validate(safe)) return { ok: false, kind: 'schema', index: i };
  }
  return { ok: true, count: effects.length };
}
