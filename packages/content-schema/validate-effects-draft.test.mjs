import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateDraftEffects } from './validate-effects-draft.mjs';
const fixtures = JSON.parse(await readFile(new URL('./effects-fixtures.json', import.meta.url), 'utf8'));
test('validates bounded draft effect shapes without authorizing them', () => {
  assert.equal(validateDraftEffects(fixtures.valid).ok, true);
  assert.deepEqual(validateDraftEffects([fixtures.invalid[0]]), { ok: false, kind: 'schema', index: 0 });
});
test('rejects oversized effect lists before schema validation', () => {
  assert.deepEqual(validateDraftEffects(Array.from({ length: 129 }, () => ({}))), { ok: false, kind: 'limits', reason: 'max_effects' });
});
test('rejects own getter without invoking it before AJV',()=>{
  let calls=0;const effect={op:'grantCredits',version:1,scope:'character'};
  Object.defineProperty(effect,'amount',{enumerable:true,get(){calls++;throw Error('getter executed');}});
  assert.deepEqual(validateDraftEffects([effect]),{ok:false,kind:'limits',reason:'invalid_property'});
  assert.equal(calls,0);
});
test('missing required and unrelated variant properties do not invoke inherited getters',()=>{
  let calls=0;const names=['version','itemId','licenseId','marketId'];
  for(const name of names) Object.defineProperty(Object.prototype,name,{configurable:true,get(){calls++;throw Error('inherited getter executed');}});
  let missing,valid;
  try {
    missing=validateDraftEffects([{op:'grantCredits',scope:'character',amount:100}]);
    valid=validateDraftEffects([{op:'grantCredits',version:1,scope:'character',amount:100}]);
  } finally {for(const name of names) delete Object.prototype[name];}
  assert.deepEqual(missing,{ok:false,kind:'schema',index:0});
  assert.deepEqual(valid,{ok:true,count:1});assert.equal(calls,0);
});
test('rejects nested objects without changing the scalar draft schema',()=>{
  assert.deepEqual(validateDraftEffects([{op:'grantCredits',version:1,scope:'character',amount:{value:100}}]),{ok:false,kind:'schema',index:0});
});
