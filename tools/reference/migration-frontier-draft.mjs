// Offline comparison of a caller-supplied history and a purported independent
// witness. Does not authenticate the witness or establish its freshness.
import { createHash } from 'node:crypto';
import { decideMigrationHistoryDraft } from './migration-history-draft.mjs';

const DIGEST = /^[0-9a-f]{64}(?![\s\S])/;

export function computeHistoryFrontierDraft(history) {
  if (!Array.isArray(history) || history.length > 9999) throw new TypeError('Invalid history');
  if (history.length && decideMigrationHistoryDraft(history, history[history.length - 1]).decision !== 'no_op') throw new TypeError('Invalid history');
  const records = history.map(({ id, sourceDigest, planDigest, compiler }) => ({ id, sourceDigest, planDigest, compiler }));
  const bytes = JSON.stringify({ format: 'b5-history-frontier-draft-v1', records });
  return { count: records.length, digest: createHash('sha256').update(bytes, 'utf8').digest('hex') };
}

export function compareHistoryFrontierDraft(history, witness) {
  if (!witness || typeof witness !== 'object' || Array.isArray(witness) || Object.getPrototypeOf(witness) !== Object.prototype ||
      Object.keys(witness).length !== 2 || !Object.hasOwn(witness, 'count') || !Object.hasOwn(witness, 'digest') ||
      !Number.isSafeInteger(witness.count) || witness.count < 0 || witness.count > 9999 ||
      typeof witness.digest !== 'string' || !DIGEST.test(witness.digest)) return { comparison: 'invalid' };
  let actual;
  try { actual = computeHistoryFrontierDraft(history); } catch { return { comparison: 'invalid' }; }
  return { comparison: actual.count === witness.count && actual.digest === witness.digest ? 'match' : 'mismatch' };
}
