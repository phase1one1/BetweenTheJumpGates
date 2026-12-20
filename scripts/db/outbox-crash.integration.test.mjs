// Explicit opt-in. Synthetic fixture only, no production campaign handlers.
// Creates and retains a fresh local test DB; does not reset or delete databases.
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { platform } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { createTestDatabase, parseDatabaseUrl, validatePair } from './core.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const enabled = process.env.B5_DB_OUTBOX_CRASH_EXPERIMENT === '1';

async function verifyTarget(client, expected) {
  const actual = await client.query('SELECT current_database() AS name');
  if (actual.rows[0]?.name !== expected) throw new Error('Connected database does not match the isolated outbox target');
}

test('outbox target guard refuses a different database before fixture writes', async () => {
  const statements = [];
  const fake = { query: async sql => { statements.push(sql); return { rows: [{ name: 'b5_dev' }] }; } };
  await assert.rejects(verifyTarget(fake, 'b5_test_outbox_fixture'), /does not match/);
  assert.deepEqual(statements, ['SELECT current_database() AS name']);
});

function waitForBoundary(child, mode) {
  return new Promise((resolveBoundary, reject) => {
    const timeout = setTimeout(() => { cleanup(); reject(new Error('Worker boundary timed out')); }, 8000);
    function cleanup() {
      clearTimeout(timeout);
      child.off('message', message);
      child.off('exit', exited);
      child.off('error', failed);
    }
    function message(value) {
      if (value?.phase !== mode) return;
      cleanup(); resolveBoundary();
    }
    function exited() { cleanup(); reject(new Error('Worker exited before boundary')); }
    function failed() { cleanup(); reject(new Error('Worker could not start')); }
    child.on('message', message);
    child.once('exit', exited);
    child.once('error', failed);
  });
}

async function killAtBoundary(url, mode) {
  const child = fork(join(here, 'fixtures/outbox-crash-worker.mjs'), [], {
    env: { ...process.env, B5_CRASH_MODE: mode, B5_EXPERIMENT_DATABASE_URL: url },
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
  });
  try {
    await waitForBoundary(child, mode);
    const exit = once(child, 'exit');
    assert.equal(child.kill('SIGKILL'), true);
    const [code, signal] = await exit;
    assert.equal(code, null);
    assert.equal(signal, 'SIGKILL');
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
  }
}

test('worker death before and after commit preserves a synthetic transaction boundary', { skip: !enabled, timeout: 45000 }, async (t) => {
  if (platform() !== 'linux') throw new Error('This experiment requires Linux SIGKILL semantics.');
  const envPath = join(root, '.env');
  if (existsSync(envPath)) process.loadEnvFile(envPath);
  const dev = process.env.DATABASE_URL;
  const source = parseDatabaseUrl(dev, 'dev');
  const name = `b5_test_outbox_${randomBytes(10).toString('hex')}`;
  const target = new URL(source.url);
  target.pathname = `/${name}`;
  validatePair(dev, target.toString());
  const { Client } = await import('pg');
  const maintenance = new Client({ connectionString: dev, connectionTimeoutMillis: 5000, query_timeout: 10000 });
  try {
    await maintenance.connect();
    await createTestDatabase(maintenance, name);
    t.diagnostic(`Created isolated experiment database ${name}; retained with synthetic rows.`);
  } finally { await maintenance.end(); }

  const db = new Client({ connectionString: target.toString(), connectionTimeoutMillis: 5000, query_timeout: 10000 });
  try {
    await db.connect();
    await verifyTarget(db, name);
    await db.query("SET statement_timeout = '8s'");
    await db.query('CREATE TABLE fixture_wallet (id text PRIMARY KEY, balance integer NOT NULL)');
    await db.query('CREATE TABLE fixture_operation (id text PRIMARY KEY, delta integer NOT NULL)');
    await db.query('CREATE TABLE fixture_outbox (operation_id text PRIMARY KEY)');
    await db.query("INSERT INTO fixture_wallet VALUES ('pilot', 100)");

    await killAtBoundary(target.toString(), 'before');
    // The killed process's open transaction cannot partially publish wallet,
    // operation or outbox state; retrying the same ID must be possible.
    assert.equal((await db.query("SELECT balance FROM fixture_wallet WHERE id = 'pilot'")).rows[0].balance, 100);
    assert.equal((await db.query("SELECT count(*)::int AS n FROM fixture_operation WHERE id = 'op_before'")).rows[0].n, 0);
    assert.equal((await db.query("SELECT count(*)::int AS n FROM fixture_outbox WHERE operation_id = 'op_before'")).rows[0].n, 0);
    await db.query('BEGIN');
    await db.query("INSERT INTO fixture_operation VALUES ('op_before',10)");
    await db.query("UPDATE fixture_wallet SET balance = balance + 10 WHERE id = 'pilot'");
    await db.query("INSERT INTO fixture_outbox VALUES ('op_before')");
    await db.query('COMMIT');

    await killAtBoundary(target.toString(), 'after');
    // Commit occurred before the process died; a duplicate key returns no new
    // grant or outbox row. This does not prove delivery or game recovery.
    await db.query('BEGIN');
    const duplicate = await db.query("INSERT INTO fixture_operation VALUES ('op_after',5) ON CONFLICT DO NOTHING RETURNING id");
    assert.equal(duplicate.rowCount, 0);
    await db.query('COMMIT');
    assert.equal((await db.query("SELECT balance FROM fixture_wallet WHERE id = 'pilot'")).rows[0].balance, 115);
    assert.equal((await db.query('SELECT count(*)::int AS n FROM fixture_operation')).rows[0].n, 2);
    assert.equal((await db.query('SELECT count(*)::int AS n FROM fixture_outbox')).rows[0].n, 2);
    t.diagnostic('Before-commit rollback and after-commit idempotent retry observed; database server was not killed.');
  } finally {
    await db.query('ROLLBACK').catch(() => {});
    await db.end();
  }
});
