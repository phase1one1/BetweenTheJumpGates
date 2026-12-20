// Opt-in PostgreSQL experiment only; creates and retains a unique synthetic DB.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { createTestDatabase, parseDatabaseUrl, validatePair } from './core.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const enabled = process.env.B5_DB_LOCK_ORDER_EXPERIMENT === '1';

async function verifyTarget(client, expected) {
  const actual = await client.query('SELECT current_database() AS name');
  if (actual.rows[0]?.name !== expected) throw new Error('Connected database does not match the isolated target');
}

test('target verification refuses an unexpected database before fixture writes', async () => {
  const statements = [];
  const fake = { query: async sql => { statements.push(sql); return { rows: [{ name: 'b5_dev' }] }; } };
  await assert.rejects(verifyTarget(fake, 'b5_test_lockorder_fixture'), /does not match/);
  assert.deepEqual(statements, ['SELECT current_database() AS name']);
});

async function waitBlocked(observer, pid) {
  const deadline = Date.now() + 4000;
  while (Date.now() < deadline) {
    const result = await observer.query('SELECT cardinality(pg_blocking_pids($1)) > 0 AS blocked', [pid]);
    if (result.rows[0].blocked) return;
    await new Promise(resolveDelay => setTimeout(resolveDelay, 25));
  }
  throw new Error('Expected lock contention was not observed');
}

test('sorted row locking serializes opposite operations; inverted ordering deadlocks', { skip: !enabled, timeout: 45000 }, async t => {
  const envPath = join(root, '.env');
  if (existsSync(envPath)) process.loadEnvFile(envPath);
  const dev = process.env.DATABASE_URL;
  const source = parseDatabaseUrl(dev, 'dev');
  const name = `b5_test_lockorder_${randomBytes(10).toString('hex')}`;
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
  const clients = [0, 1, 2].map(() => new Client({ connectionString: target.toString(), connectionTimeoutMillis: 5000, query_timeout: 10000 }));
  const [first, second, observer] = clients;
  const settled = promise => promise.then(value => ({ value }), error => ({ error }));
  try {
    await Promise.all(clients.map(client => client.connect()));
    // Do not trust the URL alone if a proxy or connection configuration routes
    // to an unexpected database. Check each connection before any fixture DDL.
    await Promise.all(clients.map(client => verifyTarget(client, name)));
    for (const client of clients) await client.query("SET statement_timeout = '8s'");
    await observer.query('CREATE TABLE fixture_resource (id text PRIMARY KEY, version integer NOT NULL)');
    await observer.query('CREATE TABLE fixture_operation (id text PRIMARY KEY)');
    await observer.query("INSERT INTO fixture_resource VALUES ('a',0), ('b',0)");
    const firstPid = (await first.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    const secondPid = (await second.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;

    // Different operation identities request the same pair in opposite input order.
    // Both lock the canonical ascending order before changing either resource.
    await first.query('BEGIN');
    await second.query('BEGIN');
    await first.query("INSERT INTO fixture_operation VALUES ('op_forward')");
    await second.query("INSERT INTO fixture_operation VALUES ('op_reverse')");
    const lock = "SELECT id FROM fixture_resource WHERE id = ANY($1::text[]) ORDER BY id FOR UPDATE";
    await first.query(lock, [['a', 'b']]);
    const waiting = settled(second.query(lock, [['b', 'a']]));
    await waitBlocked(observer, secondPid);
    await first.query("UPDATE fixture_resource SET version = version + 1 WHERE id IN ('a','b')");
    await first.query('COMMIT');
    const acquired = await waiting;
    if (acquired.error) throw acquired.error;
    assert.deepEqual(acquired.value.rows.map(row => row.id), ['a', 'b']);
    await second.query("UPDATE fixture_resource SET version = version + 1 WHERE id IN ('a','b')");
    await second.query('COMMIT');
    assert.deepEqual((await observer.query('SELECT id, version FROM fixture_resource ORDER BY id')).rows,
      [{ id: 'a', version: 2 }, { id: 'b', version: 2 }]);
    assert.equal((await observer.query('SELECT count(*)::int AS n FROM fixture_operation')).rows[0].n, 2);

    // Negative control: each transaction holds one row before requesting the other.
    await first.query('BEGIN');
    await second.query('BEGIN');
    await first.query("SELECT id FROM fixture_resource WHERE id = 'a' FOR UPDATE");
    await second.query("SELECT id FROM fixture_resource WHERE id = 'b' FOR UPDATE");
    const firstWait = settled(first.query("SELECT id FROM fixture_resource WHERE id = 'b' FOR UPDATE"));
    await waitBlocked(observer, firstPid);
    const secondWait = settled(second.query("SELECT id FROM fixture_resource WHERE id = 'a' FOR UPDATE"));
    // When a victim is chosen, roll it back so the winner can complete.
    const victim = await Promise.race([firstWait.then(result => ({ result, client: first })), secondWait.then(result => ({ result, client: second }))]);
    assert.equal(victim.result.error?.code, '40P01', 'PostgreSQL must detect a real deadlock');
    await victim.client.query('ROLLBACK');
    const [one, two] = await Promise.all([firstWait, secondWait]);
    assert.equal([one, two].filter(result => result.error?.code === '40P01').length, 1);
    assert.equal([one, two].filter(result => result.value).length, 1);
    t.diagnostic('Inverted lock-order control triggered PostgreSQL deadlock detection.');
  } finally {
    await Promise.allSettled(clients.map(client => client.query('ROLLBACK')));
    await Promise.allSettled(clients.map(client => client.end()));
  }
});
