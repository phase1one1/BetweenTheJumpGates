// Opt-in isolated PostgreSQL experiment, not a production ledger or game test.
// Creates and retains a new synthetic DB; never changes b5_dev schema or deletes data.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { createTestDatabase, parseDatabaseUrl, validatePair } from './core.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const enabled = process.env.B5_DB_IDEMPOTENCY_EXPERIMENT === '1';

async function verifyTarget(client, expected) {
  const actual = await client.query('SELECT current_database() AS name');
  if (actual.rows[0]?.name !== expected) throw new Error('Connected database does not match the isolated idempotency target');
}

test('idempotency target guard refuses a different database before fixture writes', async () => {
  const statements = [];
  const fake = { query: async sql => { statements.push(sql); return { rows: [{ name: 'b5_dev' }] }; } };
  await assert.rejects(verifyTarget(fake, 'b5_test_idempotency_fixture'), /does not match/);
  assert.deepEqual(statements, ['SELECT current_database() AS name']);
});

async function waitUntilBlocked(observer, pid) {
  const deadline = Date.now() + 4000;
  while (Date.now() < deadline) {
    const result = await observer.query('SELECT cardinality(pg_blocking_pids($1)) > 0 AS blocked', [pid]);
    if (result.rows[0].blocked) return;
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 25));
  }
  throw new Error('Expected operation-key contention was not observed.');
}

async function assertSingleEffect(client, wallet, expectedBalance, expectedCount) {
  const result = await client.query(`SELECT w.balance, count(o.id)::int AS ops FROM fixture_wallet w
    LEFT JOIN fixture_naive_operation o ON o.wallet_id = w.id
    WHERE w.id = $1 GROUP BY w.balance`, [wallet]);
  assert.equal(result.rows[0].balance, expectedBalance, 'wallet changed more than once');
  assert.equal(result.rows[0].ops, expectedCount, 'duplicate operation was committed');
}

test('committed operation retry and atomic rollback experiment with negative control', { skip: !enabled, timeout: 45000 }, async (t) => {
  const envPath = join(root, '.env');
  if (existsSync(envPath)) process.loadEnvFile(envPath);
  const dev = process.env.DATABASE_URL;
  const source = parseDatabaseUrl(dev, 'dev');
  const name = `b5_test_idempotency_${randomBytes(10).toString('hex')}`;
  const target = new URL(source.url);
  target.pathname = `/${name}`;
  validatePair(dev, target.toString());
  const { Client } = await import('pg');
  const maintenance = new Client({ connectionString: dev, connectionTimeoutMillis: 5000, query_timeout: 10000 });
  try {
    await maintenance.connect();
    await createTestDatabase(maintenance, name);
    t.diagnostic(`Created isolated experiment database ${name}; deliberately retained with synthetic rows.`);
  } finally { await maintenance.end(); }

  const clients = [0, 1, 2].map(() => new Client({ connectionString: target.toString(), connectionTimeoutMillis: 5000, query_timeout: 10000 }));
  const [first, retry, observer] = clients;
  try {
    await Promise.all(clients.map((client) => client.connect()));
    await Promise.all(clients.map((client) => verifyTarget(client, name)));
    for (const client of clients) await client.query("SET statement_timeout = '8s'");
    await observer.query('CREATE TABLE fixture_wallet (id text PRIMARY KEY, balance integer NOT NULL)');
    await observer.query('CREATE TABLE fixture_operation (id text PRIMARY KEY, wallet_id text NOT NULL, delta integer NOT NULL, resulting_balance integer)');
    await observer.query('CREATE TABLE fixture_outbox (operation_id text PRIMARY KEY, wallet_id text NOT NULL)');
    await observer.query('CREATE TABLE fixture_naive_operation (id text NOT NULL, wallet_id text NOT NULL)');
    await observer.query("INSERT INTO fixture_wallet VALUES ('safe',100), ('negative',100)");
    const retryPid = (await retry.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;

    // Both requests use the same operation ID. The retry's unique insert must
    // block while the first transaction owns its uncommitted operation key.
    await first.query('BEGIN');
    await first.query("INSERT INTO fixture_operation (id, wallet_id, delta) VALUES ('op_once','safe',10)");
    const updated = await first.query("UPDATE fixture_wallet SET balance = balance + 10 WHERE id = 'safe' RETURNING balance");
    assert.equal(updated.rows[0].balance, 110);
    await first.query("UPDATE fixture_operation SET resulting_balance = 110 WHERE id = 'op_once'");
    await first.query("INSERT INTO fixture_outbox VALUES ('op_once','safe')");
    await retry.query('BEGIN');
    const waitingRetry = retry.query("INSERT INTO fixture_operation (id, wallet_id, delta) VALUES ('op_once','safe',10) ON CONFLICT DO NOTHING RETURNING id")
      .then((value) => ({ value }), (error) => ({ error }));
    await waitUntilBlocked(observer, retryPid);
    await first.query('COMMIT');
    const retryInsert = await waitingRetry;
    if (retryInsert.error) throw retryInsert.error;
    assert.equal(retryInsert.value.rowCount, 0);
    const previous = await retry.query("SELECT resulting_balance, delta FROM fixture_operation WHERE id = 'op_once'");
    assert.deepEqual(previous.rows, [{ resulting_balance: 110, delta: 10 }]);
    await retry.query('COMMIT');

    // Failure after mutation but before commit rolls back both ledger and wallet;
    // the same operation ID can then be retried exactly once.
    await first.query('BEGIN');
    try {
      await first.query("INSERT INTO fixture_operation (id, wallet_id, delta) VALUES ('op_retry','safe',7)");
      await first.query("UPDATE fixture_wallet SET balance = balance + 7 WHERE id = 'safe'");
      await first.query("INSERT INTO fixture_outbox VALUES ('op_retry','safe')");
      await assert.rejects(first.query('SELECT 1 / 0'));
    } finally { await first.query('ROLLBACK'); }
    assert.equal((await observer.query("SELECT balance FROM fixture_wallet WHERE id = 'safe'")).rows[0].balance, 110);
    assert.equal((await observer.query("SELECT count(*)::int AS n FROM fixture_operation WHERE id = 'op_retry'")).rows[0].n, 0);
    assert.equal((await observer.query("SELECT count(*)::int AS n FROM fixture_outbox WHERE operation_id = 'op_retry'")).rows[0].n, 0);
    await first.query('BEGIN');
    await first.query("INSERT INTO fixture_operation (id, wallet_id, delta) VALUES ('op_retry','safe',7)");
    const secondUpdate = await first.query("UPDATE fixture_wallet SET balance = balance + 7 WHERE id = 'safe' RETURNING balance");
    assert.equal(secondUpdate.rows[0].balance, 117);
    await first.query("UPDATE fixture_operation SET resulting_balance = 117 WHERE id = 'op_retry'");
    await first.query("INSERT INTO fixture_outbox VALUES ('op_retry','safe')");
    await first.query('COMMIT');

    // A new client observes committed data; this does not simulate server crash.
    const fresh = new Client({ connectionString: target.toString(), connectionTimeoutMillis: 5000, query_timeout: 10000 });
    try {
      await fresh.connect();
      await verifyTarget(fresh, name);
      const state = await fresh.query("SELECT balance FROM fixture_wallet WHERE id = 'safe'");
      assert.equal(state.rows[0].balance, 117);
      assert.equal((await fresh.query('SELECT count(*)::int AS n FROM fixture_operation')).rows[0].n, 2);
      assert.equal((await fresh.query('SELECT count(*)::int AS n FROM fixture_outbox')).rows[0].n, 2);
    } finally { await fresh.end(); }

    // Deliberately flawed check-then-act: both transactions observe absence
    // before either writes, then each uses its stale observation to grant 10.
    await first.query('BEGIN');
    await retry.query('BEGIN');
    const a = await first.query("SELECT count(*)::int AS n FROM fixture_naive_operation WHERE id = 'bad'");
    const b = await retry.query("SELECT count(*)::int AS n FROM fixture_naive_operation WHERE id = 'bad'");
    assert.equal(a.rows[0].n, 0);
    assert.equal(b.rows[0].n, 0);
    await first.query("INSERT INTO fixture_naive_operation VALUES ('bad','negative')");
    await first.query("UPDATE fixture_wallet SET balance = balance + 10 WHERE id = 'negative'");
    await first.query('COMMIT');
    await retry.query("INSERT INTO fixture_naive_operation VALUES ('bad','negative')");
    await retry.query("UPDATE fixture_wallet SET balance = balance + 10 WHERE id = 'negative'");
    await retry.query('COMMIT');
    assert.equal((await observer.query("SELECT balance FROM fixture_wallet WHERE id = 'negative'")).rows[0].balance, 120);
    assert.equal((await observer.query("SELECT count(*)::int AS n FROM fixture_naive_operation WHERE id = 'bad'")).rows[0].n, 2);
    await assert.rejects(assertSingleEffect(observer, 'negative', 110, 1), /wallet changed more than once/);
    t.diagnostic('Negative control detected a duplicate check-then-act wallet grant.');
  } finally {
    await Promise.allSettled(clients.map((client) => client.query('ROLLBACK')));
    await Promise.allSettled(clients.map((client) => client.end()));
  }
});
