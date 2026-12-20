import test from 'node:test';
import assert from 'node:assert/strict';
import {setText} from './dom-text.mjs';

test('setText writes only when the text changed', () => {
  let writes = 0, text = 'a';
  const el = {get textContent() { return text; }, set textContent(v) { writes++; text = v; }};
  setText(el, 'a'); setText(el, 'a');
  assert.equal(writes, 0);
  setText(el, 'b'); setText(el, 'b');
  assert.equal(writes, 1);
  setText(el, 7); assert.equal(text, '7');
  setText(el, null); assert.equal(text, '');
  assert.equal(setText(undefined, 'x'), undefined);
});
