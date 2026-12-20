// Independent child-process test; no runtime or authorization claims.
import assert from 'node:assert/strict';
import test from 'node:test';
import { validateDraftCondition } from '../../packages/content-schema/validate-condition-draft.mjs';

test('schema probing does not invoke inherited getters from unrelated variants', () => {
  for (const key of ['conditions', 'condition', 'metricId', 'licenseId', 'itemId', 'version']) {
    const original = Object.getOwnPropertyDescriptor(Object.prototype, key);
    let calls = 0;
    try {
      Object.defineProperty(Object.prototype, key, { configurable: true, get() { calls++; throw new Error('inherited getter'); } });
      assert.equal(validateDraftCondition({ op: 'hasFlag', version: 1, flagId: 'flag.x', scope: 'world' }).ok, true);
      assert.equal(validateDraftCondition({ op: 'hasFlag', flagId: 'flag.x', scope: 'world' }).ok, false);
      assert.equal(calls, 0);
    } finally {
      if (original) Object.defineProperty(Object.prototype, key, original);
      else delete Object.prototype[key];
    }
  }
});
