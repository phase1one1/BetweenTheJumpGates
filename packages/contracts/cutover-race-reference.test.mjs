// Bounded specification reference model only: not PostgreSQL, game rules or production code.
import test from 'node:test';
import assert from 'node:assert/strict';

const initial = () => ({ epoch: 0, admissionRead: null, admissionResolved: false, run: 'none',
  admittedAtEpoch: null, worldWriteEpochs: [], sealed: false, claimed: false, ordinaryClaims: 0,
  liveCompact: false, historicalReceipt: false });

function actions(state, bug) {
  const out = [];
  const add = (name, apply) => { const next = structuredClone(state); apply(next); out.push([name, next]); };
  // The attempted old-phase admission has a separate read and commit to expose the race.
  if (state.epoch === 0 && state.admissionRead === null) add('read_old_epoch', (s) => { s.admissionRead = s.epoch; });
  if (state.admissionRead !== null && !state.admissionResolved) add('commit_admission', (s) => {
    s.admissionResolved = true;
    if (s.admissionRead === s.epoch || bug === 'stale_admission') { s.run = 'active'; s.admittedAtEpoch = s.epoch; }
  });
  if (state.epoch === 0) add('chapter_cutover', (s) => {
    s.epoch = 1;
    if (s.run === 'active') s.run = 'archive';
    s.liveCompact = false; // sponsor live window closes at the cutover in this model
  });
  if (state.run === 'active' || state.run === 'archive') add('success', (s) => {
    if (s.run === 'active' || bug === 'archive_live_write') s.worldWriteEpochs.push(s.epoch);
    s.run = 'succeeded'; s.sealed = true;
  });
  if (state.sealed && !state.claimed) add('personal_claim', (s) => {
    s.claimed = true; s.ordinaryClaims += 1;
    if (s.epoch === 0 || bug === 'late_live_compact') s.liveCompact = true;
    else s.historicalReceipt = true;
  });
  return out;
}

function violation(s) {
  if (s.admittedAtEpoch === 1) return 'old admission crossed cutover';
  if (s.worldWriteEpochs.some((epoch) => epoch !== 0)) return 'old-phase live world write after cutover';
  if (s.epoch === 1 && s.liveCompact) return 'closed sponsor restored live compact';
  if (s.ordinaryClaims > 1 || (s.claimed && !s.sealed)) return 'invalid ordinary claim';
  return null;
}

function explore(bug = null) {
  const queue = [[initial(), []]];
  const seen = new Set();
  for (let index = 0; index < queue.length; index++) {
    const [state, trace] = queue[index];
    const key = JSON.stringify(state);
    if (seen.has(key)) continue;
    seen.add(key);
    const reason = violation(state);
    if (reason) return { reason, trace, states: seen.size };
    for (const [name, next] of actions(state, bug)) queue.push([next, [...trace, name]]);
  }
  return { reason: null, trace: [], states: seen.size };
}

test('bounded cutover/admission/claim model preserves its stated invariants', () => {
  const result = explore();
  assert.equal(result.reason, null);
  assert.ok(result.states > 5);
});

test('stale pre-cutover admission is detected after epoch changes', () => {
  const result = explore('stale_admission');
  assert.equal(result.reason, 'old admission crossed cutover');
  assert.deepEqual(result.trace, ['read_old_epoch', 'chapter_cutover', 'commit_admission']);
});

test('archived historical success cannot mutate live history', () => {
  const result = explore('archive_live_write');
  assert.equal(result.reason, 'old-phase live world write after cutover');
  assert.deepEqual(result.trace, ['read_old_epoch', 'commit_admission', 'chapter_cutover', 'success']);
});

test('late personal claim cannot reactivate departed sponsor', () => {
  const result = explore('late_live_compact');
  assert.equal(result.reason, 'closed sponsor restored live compact');
  assert.deepEqual(result.trace, ['read_old_epoch', 'commit_admission', 'chapter_cutover', 'success', 'personal_claim']);
});
