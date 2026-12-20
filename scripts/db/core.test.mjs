import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { applyMigrations, createTestDatabase, parseDatabaseUrl, readMigrations, validatePair } from './core.mjs';

const dev = 'postgresql://b5_dev:b5_local_only@127.0.0.1:54329/b5_dev';
const testUrl = 'postgresql://b5_dev:b5_local_only@127.0.0.1:54329/b5_test_worker1';
test('restricts development and isolated test targets', () => {
  assert.equal(validatePair(dev, testUrl).target.name, 'b5_test_worker1');
  for (const bad of ['postgresql://x@remote/b5_dev', 'postgresql://x@127.0.0.1/production', `${dev}?host=remote`]) {
    assert.throws(() => parseDatabaseUrl(bad, 'dev'));
  }
  assert.throws(() => validatePair(dev, dev));
  assert.throws(() => validatePair(dev, testUrl.replace(':54329', ':54330')));
  assert.throws(() => parseDatabaseUrl(testUrl.replace('worker1', 'unsafe-name'), 'test'));
});

function fakeClient(history = [], failAt = '') {
  const calls = [];
  return { calls, async query(sql, args) {
    calls.push([sql, args]);
    if (sql === failAt) throw new Error('injected failure');
    if (sql.startsWith('SELECT current_database')) return { rows: [{ name: 'b5_dev' }] };
    if (sql.startsWith('SELECT current_schema')) return { rows: [{ schema: 'public', schemas: ['pg_catalog', 'public'] }] };
    if (sql.startsWith('SELECT name, sha256')) return { rows: history };
    if (sql.startsWith('SELECT 1 FROM pg_database')) return { rowCount: history.length };
    return { rows: [], rowCount: 0 };
  } };
}
const first = { name: '0001_first.sql', hash: 'one', sql: 'SELECT 1' };
const second = { name: '0002_second.sql', hash: 'two', sql: 'SELECT 2' };
test('rejects a non-public or shadowing search path before beginning a migration', async () => {
  for (const result of [
    { schema: 'fixture_alt', schemas: ['pg_catalog', 'fixture_alt', 'public'] },
    { schema: 'public', schemas: ['fixture_alt', 'pg_catalog', 'public'] },
    { schema: 'public', schemas: ['pg_temp_3', 'pg_catalog', 'public'] },
    { schema: 'pg_catalog', schemas: ['public', 'pg_catalog'] },
  ]) {
    const calls = [];
    const db = { async query(sql) {
      calls.push(sql);
      return { rows: [sql.startsWith('SELECT current_database') ? { name: 'b5_dev' } : result] };
    } };
    await assert.rejects(applyMigrations(db, 'b5_dev', [first]), /search path/);
    assert.ok(!calls.includes('BEGIN'));
  }
});
test('applies only pending migrations within a locked transaction', async () => {
  const db = fakeClient([{ name: first.name, sha256: first.hash }]);
  assert.deepEqual(await applyMigrations(db, 'b5_dev', [first, second]), [second.name]);
  assert.equal(db.calls.at(-1)[0], 'COMMIT');
  assert.ok(db.calls.some(([query]) => query.includes('pg_advisory_xact_lock')));
  assert.ok(db.calls.filter(([query]) => query.includes('b5_schema_migrations')).every(([query]) => query.includes('public.b5_schema_migrations')));
  assert.equal(db.calls.filter(([query]) => query === 'SELECT 1').length, 0);
});
test('rejects altered or out-of-order history and rolls back failures', async () => {
  const altered = fakeClient([{ name: first.name, sha256: 'changed' }]);
  await assert.rejects(applyMigrations(altered, 'b5_dev', [first]));
  assert.equal(altered.calls.at(-1)[0], 'ROLLBACK');
  const outOfOrder = fakeClient([{ name: second.name, sha256: second.hash }]);
  await assert.rejects(applyMigrations(outOfOrder, 'b5_dev', [first, second]));
  const failing = fakeClient([], 'SELECT 2');
  await assert.rejects(applyMigrations(failing, 'b5_dev', [first, second]));
  assert.equal(failing.calls.at(-1)[0], 'ROLLBACK');
});
test('never reuses or resets an existing test database', async () => {
  const db = fakeClient([{}]);
  await assert.rejects(createTestDatabase(db, 'b5_test_worker1'));
  assert.ok(!db.calls.some(([sql]) => /CREATE DATABASE|DROP DATABASE/.test(sql)));
  const fresh = fakeClient();
  await createTestDatabase(fresh, 'b5_test_worker1');
  assert.equal(fresh.calls.at(-1)[0], 'CREATE DATABASE "b5_test_worker1"');
});
test('migration file ordinals must be unique', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'b5-migrations-test-'));
  await writeFile(join(dir, '0001_first.sql'), 'SELECT 1');
  await writeFile(join(dir, '0001_duplicate.sql'), 'SELECT 2');
  await assert.rejects(readMigrations(dir), /Duplicate migration ordinal/);
});

test('migration files cannot be symlinks to content outside the directory', { skip: process.platform === 'win32' }, async () => {
  const root = await mkdtemp(join(tmpdir(), 'b5-migrations-link-test-'));
  const external = join(root, 'external.sql');
  const dir = await mkdtemp(join(root, 'migrations-'));
  await writeFile(external, 'SELECT 1');
  await symlink(external, join(dir, '0001_link.sql'));
  await assert.rejects(readMigrations(dir), /regular non-symlink/);
});
