import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('draft default bindings do not collide in declared overlapping app contexts', async () => {
  const data = JSON.parse(await readFile(new URL('../../packages/test-fixtures/input-bindings-v0.json', import.meta.url), 'utf8'));
  const contexts = { flight: ['flight'], flight_and_nontyping_ui: ['flight', 'nontyping_ui'], global_except_system: ['flight', 'nontyping_ui', 'typing_ui'] };
  const occupied = new Map();
  const actions = new Set();
  for (const binding of data.bindings) {
    assert.ok(contexts[binding.context], `unknown context ${binding.context}`);
    assert.ok(!actions.has(binding.action), `duplicate action ${binding.action}`);
    actions.add(binding.action);
    assert.ok(Array.isArray(binding.inputs) && binding.inputs.length > 0);
    for (const context of contexts[binding.context]) for (const input of binding.inputs) {
      const key = `${context}:${input}`;
      assert.ok(!occupied.has(key), `${key} conflicts between ${occupied.get(key)} and ${binding.action}`);
      occupied.set(key, binding.action);
    }
  }
  assert.equal(actions.size, 39);
});
