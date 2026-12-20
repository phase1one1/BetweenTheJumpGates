import assert from 'node:assert/strict';
import test from 'node:test';
import { computeHistoryFrontierDraft as compute, compareHistoryFrontierDraft as compare } from './migration-frontier-draft.mjs';

const record = (id, source = 'a') => ({ id, sourceDigest: source.repeat(64), planDigest: 'b'.repeat(64), compiler: 'migration-plan-draft-v1' });
const first = () => record('0001_first');
const second = () => record('0002_second');

test('independent fixed frontier detects truncation and prior edits', () => {
  const history = [first(), second()];
  const witness = compute(history);
  assert.deepEqual(compare(history, witness), { comparison: 'match' });
  assert.deepEqual(compare([first()], witness), { comparison: 'mismatch' });
  assert.deepEqual(compare([record('0001_first', 'c'), second()], witness), { comparison: 'mismatch' });
  assert.deepEqual(compare([second(), first()], witness), { comparison: 'invalid' });
});

test('a rolled-back witness is indistinguishable from a genuinely shorter history', () => {
  const short = [first()];
  const stale = compute(short);
  assert.deepEqual(compare(short, stale), { comparison: 'match' });
  // Same observable inputs also arise if a later history and its witness were
  // both rolled back. Match does not authenticate freshness or authorization.
  assert.deepEqual(compare([first()], { ...stale }), { comparison: 'match' });
});

test('rejects invalid witnesses and histories without silently repairing them', () => {
  assert.deepEqual(compare([first()], { count: 1, digest: 'A'.repeat(64) }), { comparison: 'invalid' });
  assert.deepEqual(compare([first()], { count: 1, digest: `${'a'.repeat(64)}\n` }), { comparison: 'invalid' });
  assert.deepEqual(compare([second()], compute([])), { comparison: 'invalid' });
  assert.deepEqual(compare([], { ...compute([]), extra: true }), { comparison: 'invalid' });
});
