import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateDraftCondition } from './validate-condition-draft.mjs';

test('bounds condition trees before schema validation', () => {
  let value = { op: 'hasLicense', version: 1, licenseId: 'license.test.example', scope: 'character' };
  assert.equal(validateDraftCondition(value).ok, true);
  for (let i = 0; i < 10000; i++) value = { op: 'not', version: 1, condition: value };
  assert.deepEqual(validateDraftCondition(value), { ok: false, kind: 'limits', reason: 'max_depth' });
});
test('rejects invalid shape after bounded traversal', () => {
  assert.deepEqual(validateDraftCondition({ op: 'hasLicense', version: 99, licenseId: 'license.test.example', scope: 'character' }), { ok: false, kind: 'schema' });
});
test('rejects a property getter before schema validation can read it',()=>{
  let calls=0;
  const condition={op:'hasLicense',version:1,scope:'character'};
  Object.defineProperty(condition,'licenseId',{enumerable:true,get(){calls++;throw Error('must not execute');}});
  assert.deepEqual(validateDraftCondition(condition),{ok:false,kind:'limits',reason:'invalid_property'});
  assert.equal(calls,0);
});
test('missing required fields do not consult inherited getters',()=>{
  let calls=0;
  Object.defineProperty(Object.prototype,'version',{configurable:true,get(){calls++;throw Error('inherited getter executed');}});
  let result;
  try { result=validateDraftCondition({op:'hasFlag',flagId:'flag.test.ready',scope:'world'}); }
  finally { delete Object.prototype.version; }
  assert.deepEqual(result,{ok:false,kind:'schema'});
  assert.equal(calls,0);
});
test('valid condition ignores inherited getters for fields of other schema variants',()=>{
  let calls=0;const names=['conditions','condition','metricId','licenseId','itemId'];
  for(const name of names) Object.defineProperty(Object.prototype,name,{configurable:true,get(){calls++;throw Error('inherited getter executed');}});
  let result;
  try { result=validateDraftCondition({op:'hasFlag',version:1,flagId:'flag.test.ready',scope:'world'}); }
  finally { for(const name of names) delete Object.prototype[name]; }
  assert.deepEqual(result,{ok:true,nodes:1});assert.equal(calls,0);
});
