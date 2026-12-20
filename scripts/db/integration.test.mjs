// Explicit opt-in: creates one fresh local test database and deliberately retains it.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { applyMigrations, createTestDatabase, parseDatabaseUrl, validatePair } from './core.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const enabled = process.env.B5_DB_INTEGRATION === '1';

async function verifyTarget(client, expected) {
  const actual = await client.query('SELECT current_database() AS name');
  if (actual.rows[0]?.name !== expected) throw new Error('Connected database does not match the isolated migration target');
}

test('migration fixture target guard refuses a different database before fixture writes', async () => {
  const statements = [];
  const fake = { query: async sql => { statements.push(sql); return { rows: [{ name: 'b5_dev' }] }; } };
  await assert.rejects(verifyTarget(fake, 'b5_test_integration_fixture'), /does not match/);
  assert.deepEqual(statements, ['SELECT current_database() AS name']);
});

test('isolated PostgreSQL migration retries, rollback and concurrency', { skip: !enabled, timeout: 30000 }, async (t) => {
  const envPath = join(root, '.env');
  if (existsSync(envPath)) process.loadEnvFile(envPath);
  const dev = process.env.DATABASE_URL;
  const source = parseDatabaseUrl(dev, 'dev');
  const name = `b5_test_integration_${randomBytes(10).toString('hex')}`;
  const testUrl = new URL(source.url);
  testUrl.pathname = `/${name}`;
  validatePair(dev, testUrl.toString());
  const { Client } = await import('pg');
  const maintenance = new Client({ connectionString: dev, connectionTimeoutMillis: 5000, query_timeout: 10000 });
  let created = false;
  try {
    await maintenance.connect();
    // createTestDatabase reads system catalog from b5_dev, but never writes its schema.
    await createTestDatabase(maintenance, name);
    created = true;
    t.diagnostic(`Created isolated database ${name}; retained deliberately with fixture data.`);
    await assert.rejects(createTestDatabase(maintenance, name), /already exists/);
  } finally {
    await maintenance.end();
  }
  assert.equal(created, true);

  const clients = [0, 1].map(() => new Client({ connectionString: testUrl.toString(), connectionTimeoutMillis: 5000, query_timeout: 10000 }));
  const first = { name: '0001_fixture.sql', hash: 'test-fixture-one', sql: 'CREATE TABLE b5_integration_fixture (id integer PRIMARY KEY)' };
  const second = { name: '0002_fixture.sql', hash: 'test-fixture-two', sql: 'CREATE TABLE b5_integration_second (id integer PRIMARY KEY)' };
  const failure = { name: '0003_failure.sql', hash: 'test-fixture-failure', sql: 'SELECT 1 / 0' };
  try {
    await Promise.all(clients.map((client) => client.connect()));
    // This must precede even the intentionally wrong expected-name probe below:
    // otherwise a misrouted b5_dev connection could actually run that migration.
    await Promise.all(clients.map((client) => verifyTarget(client, name)));
    for (const client of clients) await client.query("SET statement_timeout = '8s'");
    // Deliberately supply the wrong expected name while connected to the fresh
    // test DB: the guard must reject before even creating its migration ledger.
    await assert.rejects(applyMigrations(clients[0], 'b5_dev', [first]), /does not match/);
    const before = await clients[0].query("SELECT to_regclass('public.b5_schema_migrations') AS name");
    assert.equal(before.rows[0].name, null);
    await assert.rejects(createTestDatabase(clients[0], name), /must connect to b5_dev/);

    // A redirected search path previously created a distinct ledger elsewhere.
    // Reject it before BEGIN and show that the alternate ledger was not created.
    await clients[0].query('CREATE SCHEMA b5_fixture_alt');
    await clients[0].query('SET search_path TO b5_fixture_alt, public');
    await assert.rejects(applyMigrations(clients[0], name, [first]), /search path/);
    assert.equal((await clients[0].query("SELECT to_regclass('b5_fixture_alt.b5_schema_migrations') AS name")).rows[0].name, null);
    await clients[0].query('SET search_path TO public');

    assert.deepEqual(await applyMigrations(clients[0], name, [first]), [first.name]);
    assert.deepEqual(await applyMigrations(clients[0], name, [first]), []);
    await assert.rejects(applyMigrations(clients[0], name, [{ ...first, hash: 'changed' }]));
    await assert.rejects(applyMigrations(clients[0], name, []), /missing or changed/);

    // Tamper only with this newly created test DB's fixture ledger; verify the
    // runner detects the edit and leaves the recorded value untouched.
    await clients[0].query('UPDATE b5_schema_migrations SET sha256 = $1 WHERE name = $2', ['tampered', first.name]);
    try {
      await assert.rejects(applyMigrations(clients[0], name, [first, second]), /missing or changed/);
      const tampered = await clients[0].query('SELECT sha256 FROM b5_schema_migrations WHERE name = $1', [first.name]);
      assert.equal(tampered.rows[0].sha256, 'tampered');
      assert.equal((await clients[0].query("SELECT to_regclass('public.b5_integration_second') AS name")).rows[0].name, null);
    } finally {
      await clients[0].query('UPDATE b5_schema_migrations SET sha256 = $1 WHERE name = $2', [first.hash, first.name]);
    }

    // Repeating a failing batch must remain a rollback each time, including
    // the earlier valid statement in that same transaction.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await assert.rejects(applyMigrations(clients[0], name, [first, second, failure]));
      const rollback = await clients[0].query("SELECT to_regclass('public.b5_integration_second') AS name");
      assert.equal(rollback.rows[0].name, null);
      const history = await clients[0].query('SELECT name, sha256 FROM b5_schema_migrations ORDER BY name');
      assert.deepEqual(history.rows, [{ name: first.name, sha256: first.hash }]);
    }
    const results = await Promise.all(clients.map((client) => applyMigrations(client, name, [first, second])));
    assert.deepEqual(results.map((result) => result.length).sort(), [0, 1]);
    assert.deepEqual(await applyMigrations(clients[0], name, [first, second]), []);
    const finalHistory = await clients[0].query('SELECT name FROM b5_schema_migrations ORDER BY name');
    assert.deepEqual(finalHistory.rows.map((row) => row.name), [first.name, second.name]);

    // A migration can create a temporary relation after the initial path check.
    // PostgreSQL then searches pg_temp first for unqualified table references.
    const shadow = { name: '0003_temp_shadow.sql', hash: 'test-temp-shadow', sql: 'CREATE TEMP TABLE b5_schema_migrations (name text PRIMARY KEY, sha256 text NOT NULL)' };
    assert.deepEqual(await applyMigrations(clients[0], name, [first, second, shadow]), [shadow.name]);
    const publicRecord = await clients[0].query('SELECT sha256 FROM public.b5_schema_migrations WHERE name = $1', [shadow.name]);
    const tempRecord = await clients[0].query('SELECT sha256 FROM pg_temp.b5_schema_migrations WHERE name = $1', [shadow.name]);
    assert.deepEqual(publicRecord.rows, [{ sha256: shadow.hash }]);
    assert.equal(tempRecord.rowCount, 0);
  } finally {
    await Promise.all(clients.map((client) => client.end()));
  }
});
