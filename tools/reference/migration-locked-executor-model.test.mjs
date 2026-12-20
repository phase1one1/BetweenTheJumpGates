import assert from 'node:assert/strict';
import test from 'node:test';
import { compileMigrationPlanDraft } from './migration-plan-draft.mjs';
import { createSyntheticMigrationExecutor } from './migration-locked-executor-model.mjs';

const document = table => ({ version: 1, operations: [{ kind: 'create_table', table, columns: [{ name: 'value', type: 'integer', nullable: false }] }] });
const candidate = doc => ({ id: '0001_first', sourceDigest: 'a'.repeat(64), planDigest: compileMigrationPlanDraft(doc).sha256, compiler: 'migration-plan-draft-v1' });
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };

test('serializes fake concurrent exact retries and rechecks committed history', async () => {
  const model = createSyntheticMigrationExecutor({ target: 'synthetic_fixture' });
  const doc = document('fixture_a');
  const entered = deferred(), release = deferred();
  const first = model.submit({ candidate: candidate(doc), document: doc, onLocked: async () => { entered.resolve(); await release.promise; } });
  await entered.promise;
  let secondEntered = false;
  const second = model.submit({ candidate: candidate(doc), document: doc, onLocked: async () => { secondEntered = true; } });
  await Promise.resolve();
  assert.equal(secondEntered, false);
  release.resolve();
  assert.deepEqual(await first, { decision: 'applied' });
  assert.deepEqual(await second, { decision: 'no_op' });
  assert.equal(model.snapshot().history.length, 1);
  assert.equal(model.snapshot().statements.length, 1);
});

test('a different plan for the same ordinal conflicts without publishing it', async () => {
  const model = createSyntheticMigrationExecutor({ target: 'synthetic_fixture' });
  const a = document('fixture_a'), b = document('fixture_b');
  assert.deepEqual(await model.submit({ candidate: candidate(a), document: a }), { decision: 'applied' });
  assert.deepEqual(await model.submit({ candidate: candidate(b), document: b }), { decision: 'conflict' });
  assert.equal(model.snapshot().statements.length, 1);
  assert.match(model.snapshot().statements[0], /fixture_a/);
});

test('a concurrent changed-plan contender rechecks after the first fake commit', async () => {
  const model = createSyntheticMigrationExecutor({ target: 'synthetic_fixture' });
  const a = document('fixture_a'), b = document('fixture_b');
  const entered = deferred(), release = deferred();
  const first = model.submit({ candidate: candidate(a), document: a, onLocked: async () => { entered.resolve(); await release.promise; } });
  await entered.promise;
  let secondEntered = false;
  const second = model.submit({ candidate: candidate(b), document: b, onLocked: async () => { secondEntered = true; } });
  await Promise.resolve();
  assert.equal(secondEntered, false);
  release.resolve();
  assert.deepEqual(await first, { decision: 'applied' });
  assert.deepEqual(await second, { decision: 'conflict' });
  assert.deepEqual(model.snapshot().statements, compileMigrationPlanDraft(a).statements);
  assert.equal(model.snapshot().history.length, 1);
});

test('a failed test barrier releases the in-memory lock for a later submission', async () => {
  const model = createSyntheticMigrationExecutor({ target: 'synthetic_fixture' });
  const doc = document('fixture_a');
  await assert.rejects(model.submit({ candidate: candidate(doc), document: doc, onLocked: async () => { throw new Error('fixture barrier failed'); } }), /fixture barrier failed/);
  assert.deepEqual(model.snapshot(), { history: [], statements: [] });
  assert.deepEqual(await model.submit({ candidate: candidate(doc), document: doc }), { decision: 'applied' });
});

test('pre-commit failure, wrong plan digest and wrong target publish no model effects', async () => {
  assert.throws(() => createSyntheticMigrationExecutor({ target: 'b5_dev' }), TypeError);
  const model = createSyntheticMigrationExecutor({ target: 'synthetic_fixture' });
  const doc = document('fixture_a');
  assert.deepEqual(await model.submit({ candidate: candidate(doc), document: doc, failBeforeCommit: true }), { decision: 'rolled_back' });
  assert.deepEqual(await model.submit({ candidate: { ...candidate(doc), planDigest: '0'.repeat(64) }, document: doc }), { decision: 'plan_mismatch' });
  assert.deepEqual(model.snapshot(), { history: [], statements: [] });
});
