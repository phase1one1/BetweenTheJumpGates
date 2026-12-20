import assert from 'node:assert/strict';
import test from 'node:test';
import { modelMigrationExecution } from './migration-executor-model.mjs';

const fixture = () => ({ version: 1, operations: [{ kind: 'create_table', table: 'fixture_a', columns: [{ name: 'value', type: 'integer', nullable: false }] }] });
const names = result => result.calls.map(call => call.name);

test('offline fake stages the compiled plan and ledger before a modeled commit', () => {
  const result = modelMigrationExecution(fixture());
  assert.equal(result.outcome, 'committed');
  assert.deepEqual(names(result), ['begin', 'statement:0', 'ledger', 'commit_before']);
  assert.deepEqual(result.committedStatements, ['CREATE TABLE "public"."fixture_a" ("value" integer NOT NULL);']);
  assert.equal(result.committedLedger, result.calls[2].payload);
  assert.match(result.committedLedger, /^[a-f0-9]{64}$/);
});

test('known failures before commit cannot publish fake statements or ledger', () => {
  const expected = {
    begin: ['begin'],
    'statement:0': ['begin', 'statement:0', 'rollback'],
    ledger: ['begin', 'statement:0', 'ledger', 'rollback'],
    commit_before: ['begin', 'statement:0', 'ledger', 'commit_before', 'rollback'],
  };
  for (const [failAt, sequence] of Object.entries(expected)) {
    const result = modelMigrationExecution(fixture(), { failAt });
    assert.equal(result.outcome, 'rolled_back_or_not_started');
    assert.deepEqual(names(result), sequence);
    assert.deepEqual(result.committedStatements, []);
    assert.equal(result.committedLedger, null);
  }
});

test('invalid documents or fault names fail before modeled execution', () => {
  const invalid = fixture(); invalid.operations[0].table = 'x; COMMIT';
  assert.throws(() => modelMigrationExecution(invalid), TypeError);
  assert.throws(() => modelMigrationExecution(fixture(), { failAt: 'commit_after' }), TypeError);
  assert.throws(() => modelMigrationExecution(fixture(), { failAt: 'statement:1' }), TypeError);
  assert.throws(() => modelMigrationExecution(fixture(), { failAt: 'statement:00' }), TypeError);
});

test('a later modeled statement failure rolls back all earlier staged statements', () => {
  const input = fixture();
  input.operations.push({ kind: 'create_table', table: 'fixture_b', columns: [{ name: 'value', type: 'integer', nullable: true }] });
  const result = modelMigrationExecution(input, { failAt: 'statement:1' });
  assert.deepEqual(names(result), ['begin', 'statement:0', 'statement:1', 'rollback']);
  assert.deepEqual(result.committedStatements, []);
  assert.equal(result.committedLedger, null);
});
