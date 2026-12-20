import assert from 'node:assert/strict';
import test from 'node:test';
import { compileMigrationPlanDraft } from './migration-plan-draft.mjs';

const valid = () => ({ version: 1, operations: [{ kind: 'create_table', table: 'fixture_pilot', columns: [
  { name: 'name', type: 'text', nullable: false }, { name: 'active', type: 'boolean', nullable: true },
] }] });

test('draft compilation is deterministic, schema-qualified and order-sensitive', () => {
  const one = compileMigrationPlanDraft(valid());
  assert.deepEqual(one.statements, ['CREATE TABLE "public"."fixture_pilot" ("name" text NOT NULL, "active" boolean);']);
  assert.match(one.sha256, /^[0-9a-f]{64}$/);
  assert.deepEqual(compileMigrationPlanDraft(valid()), one);
  const reordered = valid(); reordered.operations[0].columns.reverse();
  assert.notEqual(compileMigrationPlanDraft(reordered).sha256, one.sha256);
});

test('rejects SQL fragments, transaction control, unsupported fields and duplicate identifiers', () => {
  for (const table of ['pilot; COMMIT', 'a"; DROP TABLE x', 'pg_temp', 'b5_schema_migrations', 'A', 'a'.repeat(49)]) {
    const doc = valid(); doc.operations[0].table = table;
    assert.throws(() => compileMigrationPlanDraft(doc), TypeError);
  }
  for (const type of ['integer); COMMIT; --', 'serial', 'text[]']) {
    const doc = valid(); doc.operations[0].columns[0].type = type;
    assert.throws(() => compileMigrationPlanDraft(doc), TypeError);
  }
  const duplicate = valid(); duplicate.operations[0].columns.push({ ...duplicate.operations[0].columns[0] });
  assert.throws(() => compileMigrationPlanDraft(duplicate), TypeError);
  const raw = valid(); raw.operations[0].sql = 'COMMIT';
  assert.throws(() => compileMigrationPlanDraft(raw), TypeError);
  const getter = valid(); Object.defineProperty(getter.operations[0], 'table', { get() { throw new Error('must not run'); } });
  assert.throws(() => compileMigrationPlanDraft(getter), TypeError);
});

test('rejects malformed plans, excessive size and unsupported operations', () => {
  assert.throws(() => compileMigrationPlanDraft({ version: 1, operations: [] }), TypeError);
  const unknown = valid(); unknown.operations[0].kind = 'execute_sql';
  assert.throws(() => compileMigrationPlanDraft(unknown), TypeError);
  const excess = valid(); excess.operations = Array.from({ length: 33 }, () => valid().operations[0]);
  assert.throws(() => compileMigrationPlanDraft(excess), TypeError);
  const duplicate = valid(); duplicate.operations.push(valid().operations[0]);
  assert.throws(() => compileMigrationPlanDraft(duplicate), TypeError);
});
