// Offline proposal only; no database connection or migration execution.
const ID = /^(\d{4})_([a-z][a-z0-9_]{0,31})(?![\s\S])/;
const DIGEST = /^[0-9a-f]{64}(?![\s\S])/;
const KEYS = ['id', 'sourceDigest', 'planDigest', 'compiler'];

function validRecord(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record) || Object.getPrototypeOf(record) !== Object.prototype) return false;
  if (Object.keys(record).length !== KEYS.length || KEYS.some(key => !Object.hasOwn(record, key))) return false;
  return typeof record.id === 'string' && ID.test(record.id) && record.id.slice(0, 4) !== '0000' &&
    typeof record.sourceDigest === 'string' && DIGEST.test(record.sourceDigest) &&
    typeof record.planDigest === 'string' && DIGEST.test(record.planDigest) &&
    record.compiler === 'migration-plan-draft-v1';
}

// JSON-derived records only; input parsing and digest computation are outside
// this model. This is not a transaction, lock or database migration executor.
export function decideMigrationHistoryDraft(history, candidate) {
  if (!Array.isArray(history) || history.length > 9999 || !validRecord(candidate)) return { decision: 'invalid_input' };
  for (let i = 0; i < history.length; i++) {
    const entry = history[i];
    if (!validRecord(entry) || Number(entry.id.slice(0, 4)) !== i + 1) return { decision: 'invalid_history' };
  }
  const ordinal = Number(candidate.id.slice(0, 4));
  if (ordinal <= history.length) {
    const previous = history[ordinal - 1];
    return { decision: KEYS.every(key => previous[key] === candidate[key]) ? 'no_op' : 'conflict' };
  }
  return { decision: ordinal === history.length + 1 ? 'apply' : 'out_of_order' };
}
