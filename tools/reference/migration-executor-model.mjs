// Offline fake-client sequencing model only. It cannot accept a real client,
// connect to PostgreSQL, or authorize migration execution.
import { compileMigrationPlanDraft } from './migration-plan-draft.mjs';

export function modelMigrationExecution(document, { failAt = 'none' } = {}) {
  // Compile before any modeled transaction or effects.
  const plan = compileMigrationPlanDraft(document);
  const statementFailure = typeof failAt === 'string' ? /^statement:(0|[1-9]\d*)$/.exec(failAt) : null;
  if (!['none', 'begin', 'ledger', 'commit_before'].includes(failAt) &&
      (!statementFailure || Number(statementFailure[1]) >= plan.statements.length)) throw new TypeError('Unsupported fault');
  const calls = [];
  let open = false;
  let staged = [];
  let ledger = null;
  let committedStatements = [];
  let committedLedger = null;
  function call(name, payload) {
    calls.push(payload === undefined ? { name } : { name, payload });
    if (failAt === name) throw new Error('injected failure');
  }
  try {
    call('begin');
    open = true;
    for (const [index, sql] of plan.statements.entries()) {
      call(`statement:${index}`, sql);
      staged.push(sql);
    }
    // The fake ledger stores only an illustrative plan digest. No SQL is sent.
    call('ledger', plan.sha256);
    ledger = plan.sha256;
    call('commit_before'); // A known pre-commit failure, not ambiguous commit.
    committedStatements = staged;
    committedLedger = ledger;
    open = false;
    return { outcome: 'committed', calls, committedStatements, committedLedger };
  } catch {
    if (open) {
      calls.push({ name: 'rollback' });
      staged = [];
      ledger = null;
      open = false;
    }
    return { outcome: 'rolled_back_or_not_started', calls, committedStatements, committedLedger };
  }
}
