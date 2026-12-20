// Opt-in negative experiment: synthetic SQL only, in a new retained test DB.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { applyMigrations, createTestDatabase, parseDatabaseUrl, validatePair } from './core.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const enabled = process.env.B5_DB_TX_CONTROL_EXPERIMENT === '1';

test('trusted migration COMMIT can escape the intended atomic migration batch', { skip: !enabled, timeout: 30000 }, async t => {
  const envPath = join(root, '.env');
  if (existsSync(envPath)) process.loadEnvFile(envPath);
  const dev = process.env.DATABASE_URL;
  const source = parseDatabaseUrl(dev, 'dev');
  const name = `b5_test_txcontrol_${randomBytes(10).toString('hex')}`;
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
    const actual = await db.query('SELECT current_database() AS name');
    if (actual.rows[0]?.name !== name) throw new Error('Connected database does not match the isolated target');
    await db.query("SET statement_timeout = '8s'");
    const migration = {
      name: '0001_txcontrol.sql', hash: 'synthetic-tx-control',
      sql: 'CREATE TABLE public.fixture_txcontrol_escape (id integer); COMMIT; SELECT 1 / 0',
    };
    await assert.rejects(applyMigrations(db, name, [migration]));
    const escaped = await db.query("SELECT to_regclass('public.fixture_txcontrol_escape') IS NOT NULL AS exists");
    assert.equal(escaped.rows[0].exists, true, 'the explicit COMMIT left the fixture table committed');
    const history = await db.query('SELECT count(*)::int AS n FROM public.b5_schema_migrations WHERE name = $1', [migration.name]);
    assert.equal(history.rows[0].n, 0, 'the failed migration was never recorded');
    t.diagnostic('Negative example: fixture DDL survived failed migration without a ledger entry.');
  } finally { await db.end(); }
});
