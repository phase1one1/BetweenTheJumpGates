import assert from 'node:assert/strict';
import test from 'node:test';
import { decideMigrationHistoryDraft as decide } from './migration-history-draft.mjs';

const record = (id, source = 'a', plan = 'b') => ({ id, sourceDigest: source.repeat(64), planDigest: plan.repeat(64), compiler: 'migration-plan-draft-v1' });
const first = () => record('0001_first');
const second = () => record('0002_second');

test('contiguous ordered history admits next entry and replays exact historical entries as no-op', () => {
  assert.deepEqual(decide([], first()), { decision: 'apply' });
  assert.deepEqual(decide([first()], second()), { decision: 'apply' });
  assert.deepEqual(decide([first(), second()], first()), { decision: 'no_op' });
  assert.deepEqual(decide([first()], record('0003_third')), { decision: 'out_of_order' });
});

test('reusing an applied ordinal with a changed id or digest conflicts', () => {
  for (const candidate of [record('0001_other'), record('0001_first','c'), record('0001_first','a','c')]) {
    assert.deepEqual(decide([first()], candidate), { decision: 'conflict' });
  }
  assert.deepEqual(decide([first()], { ...first(), compiler: 'different' }), { decision: 'invalid_input' });
});

test('rejects missing, repeated, reordered or malformed history and invalid candidates', () => {
  for (const history of [[second()], [first(), first()], [second(), first()], [null]]) {
    assert.deepEqual(decide(history, second()), { decision: 'invalid_history' });
  }
  for (const candidate of [{ ...first(), id: '0000_zero' }, { ...first(), sourceDigest: 'A'.repeat(64) }, { ...first(), sourceDigest: `${'a'.repeat(64)}\n` }, { ...first(), extra: true }, { ...first(), id: '0001_first;COMMIT' }, { ...first(), id: '0001_first\n' }]) {
    assert.deepEqual(decide([], candidate), { decision: 'invalid_input' });
  }
});
