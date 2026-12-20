import assert from 'node:assert/strict';
import test from 'node:test';
import {parseStrictJsonDraft, StrictJsonError} from '../../packages/content-schema/strict-json-draft.mjs';

const expectedBytes = error => error instanceof StrictJsonError && error.code === 'expected_bytes';

test('rejects other typed arrays even with a spoofed Uint8Array prototype', () => {
  for (const Constructor of [Int8Array, Uint8ClampedArray]) {
    const view = new Constructor([123, 125]);
    Object.setPrototypeOf(view, Uint8Array.prototype);
    assert.throws(() => parseStrictJsonDraft(view), expectedBytes);
  }
});

test('detached and out-of-bounds resizable views fail with the parser error', () => {
  const detached = new Uint8Array([123, 125]);
  structuredClone(detached.buffer, {transfer: [detached.buffer]});
  assert.throws(() => parseStrictJsonDraft(detached), expectedBytes);
  const backing = new ArrayBuffer(8, {maxByteLength: 16});
  const view = new Uint8Array(backing, 2, 2);
  view.set([123, 125]);
  assert.deepEqual(parseStrictJsonDraft(view), {});
  backing.resize(2);
  assert.throws(() => parseStrictJsonDraft(view), expectedBytes);
});

test('only the selected byte-view slice is read, including on resizable storage', () => {
  const backing = new ArrayBuffer(8, {maxByteLength: 16});
  const all = new Uint8Array(backing);
  all.set([120, 123, 125, 121]);
  const view = new Uint8Array(backing, 1, 2);
  assert.deepEqual(parseStrictJsonDraft(view), {});
});
