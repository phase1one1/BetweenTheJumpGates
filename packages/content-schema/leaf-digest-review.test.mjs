// Independent shared-memory guard regressions, no filesystem or concurrent worker required.
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import { sha256BytesV1 } from './leaf-digest.mjs';

test('rejects shared backing even if the view shadows its buffer property', () => {
  const view = new Uint8Array(new SharedArrayBuffer(3));
  view.set([97, 98, 99]);
  Object.defineProperty(view, 'buffer', { value: new ArrayBuffer(3) });
  assert.throws(() => sha256BytesV1(view), TypeError);
});

test('rejects a current-realm byte view of another realm shared backing', () => {
  const shared = runInNewContext('new SharedArrayBuffer(3)');
  const view = new Uint8Array(shared);
  assert.throws(() => sha256BytesV1(view), TypeError);
});
