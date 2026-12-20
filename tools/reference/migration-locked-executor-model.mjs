// Test-only synthetic executor model. No PostgreSQL client or SQL transport can
// be passed in; the lock and all effects exist only in this process.
import { compileMigrationPlanDraft } from './migration-plan-draft.mjs';
import { decideMigrationHistoryDraft } from './migration-history-draft.mjs';

export function createSyntheticMigrationExecutor({ target } = {}) {
  if (target !== 'synthetic_fixture') throw new TypeError('Only the in-memory synthetic target is supported');
  let tail = Promise.resolve();
  let history = [];
  let statements = [];

  return Object.freeze({
    async submit({ candidate, document, onLocked = async () => {}, failBeforeCommit = false }) {
      // JSON-derived input only; snapshot before waiting on the fake lock.
      const request = structuredClone({ candidate, document });
      const plan = compileMigrationPlanDraft(request.document);
      if (request.candidate?.planDigest !== plan.sha256) return { decision: 'plan_mismatch' };
      const previous = tail;
      let release;
      tail = new Promise(resolve => { release = resolve; });
      await previous;
      try {
        await onLocked(); // Explicit test barrier, never a production callback.
        const result = decideMigrationHistoryDraft(history, request.candidate);
        if (result.decision !== 'apply') return result;
        const stagedHistory = [...history, request.candidate];
        const stagedStatements = [...statements, ...plan.statements];
        if (failBeforeCommit) return { decision: 'rolled_back' };
        history = stagedHistory;
        statements = stagedStatements;
        return { decision: 'applied' };
      } finally { release(); }
    },
    snapshot() { return structuredClone({ history, statements }); },
  });
}
