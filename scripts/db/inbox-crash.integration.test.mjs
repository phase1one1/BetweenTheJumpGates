// Opt-in synthetic experiment; creates and retains a unique local test DB.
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
const enabled = process.env.B5_DB_INBOX_CRASH_EXPERIMENT === '1';

async function verifyTarget(client, expected) {
  const actual = await client.query('SELECT current_database() AS name');
  if (actual.rows[0]?.name !== expected) throw new Error('Connected database does not match the isolated inbox target');
}

test('inbox target guard refuses a different database before fixture writes', async () => {
  const statements = [];
  const fake = { query: async sql => { statements.push(sql); return { rows: [{ name: 'b5_dev' }] }; } };
  await assert.rejects(verifyTarget(fake, 'b5_test_inbox_fixture'), /does not match/);
  assert.deepEqual(statements, ['SELECT current_database() AS name']);
});

async function killAfterCommit(url, mode) {
  const child = fork(join(here, 'fixtures/inbox-crash-worker.mjs'), [], {
    env: { ...process.env, B5_INBOX_MODE: mode, B5_EXPERIMENT_DATABASE_URL: url },
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
  });
  try {
    await new Promise((resolveBoundary, reject) => {
      const timer = setTimeout(() => { cleanup(); reject(new Error('Worker timed out')); }, 8000);
      const cleanup = () => { clearTimeout(timer); child.off('message', message); child.off('exit', exit); child.off('error', error); };
      const message = value => { if (value?.phase === mode) { cleanup(); resolveBoundary(); } };
      const exit = () => { cleanup(); reject(new Error('Worker exited before commit boundary')); };
      const error = () => { cleanup(); reject(new Error('Worker could not start')); };
      child.on('message', message); child.once('exit', exit); child.once('error', error);
    });
    const exited = once(child, 'exit');
    assert.equal(child.kill('SIGKILL'), true);
    const [code, signal] = await exited;
    assert.equal(code, null);
    assert.equal(signal, 'SIGKILL');
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
  }
}

async function retry(db, id) {
  await db.query('BEGIN');
  try {
    const inserted = await db.query('INSERT INTO fixture_applied VALUES ($1) ON CONFLICT DO NOTHING RETURNING id', [id]);
    if (inserted.rowCount) await db.query('UPDATE fixture_projection SET value = value + 1 WHERE id = $1', [id]);
    await db.query('COMMIT');
  } catch (error) { await db.query('ROLLBACK'); throw error; }
}

test('consumer process death after apply and before acknowledgment: synthetic retry', { skip: !enabled, timeout: 45000 }, async t => {
  if (platform() !== 'linux') throw new Error('Experiment requires Linux SIGKILL semantics');
  const envPath = join(root, '.env');
  if (existsSync(envPath)) process.loadEnvFile(envPath);
  const dev = process.env.DATABASE_URL;
  const source = parseDatabaseUrl(dev, 'dev');
  const name = `b5_test_inbox_${randomBytes(10).toString('hex')}`;
  const target = new URL(source.url);
  target.pathname = `/${name}`;
  validatePair(dev, target.toString());
  const { Client } = await import('pg');
  const maintenance = new Client({ connectionString: dev, connectionTimeoutMillis: 5000, query_timeout: 10000 });
  try {
    await maintenance.connect();
    await createTestDatabase(maintenance, name);
    t.diagnostic(`Created isolated synthetic database ${name}; retained.`);
  } finally { await maintenance.end(); }
  const db = new Client({ connectionString: target.toString(), connectionTimeoutMillis: 5000, query_timeout: 10000 });
  try {
    await db.connect();
    await verifyTarget(db, name);
    await db.query("SET statement_timeout = '8s'");
    await db.query('CREATE TABLE fixture_applied (id text PRIMARY KEY)');
    await db.query('CREATE TABLE fixture_projection (id text PRIMARY KEY, value integer NOT NULL)');
    await db.query("INSERT INTO fixture_projection VALUES ('atomic',0),('broken',0)");
    await killAfterCommit(target.toString(), 'atomic');
    await retry(db, 'atomic');
    assert.equal((await db.query("SELECT value FROM fixture_projection WHERE id = 'atomic'")).rows[0].value, 1);
    await killAfterCommit(target.toString(), 'broken');
    await retry(db, 'broken');
    const broken = (await db.query("SELECT value FROM fixture_projection WHERE id = 'broken'")).rows[0].value;
    assert.equal(broken, 2);
    assert.throws(() => assert.equal(broken, 1), assert.AssertionError);
    t.diagnostic('Negative control detected replay after an effect committed without its marker.');
  } finally { await db.query('ROLLBACK').catch(() => {}); await db.end(); }
});
