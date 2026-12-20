// Opt-in bounded PostgreSQL experiment, NOT a game/campaign implementation test.
// Creates and retains a new test database; never changes b5_dev schema or deletes data.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { createTestDatabase, parseDatabaseUrl, validatePair } from './core.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const enabled = process.env.B5_DB_CUTOVER_EXPERIMENT === '1';

async function verifyTarget(client, expected) {
  const actual = await client.query('SELECT current_database() AS name');
  if (actual.rows[0]?.name !== expected) throw new Error('Connected database does not match the isolated cutover target');
}

test('cutover target guard refuses a different database before fixture writes', async () => {
  const statements = [];
  const fake = { query: async sql => { statements.push(sql); return { rows: [{ name: 'b5_dev' }] }; } };
  await assert.rejects(verifyTarget(fake, 'b5_test_cutover_fixture'), /does not match/);
  assert.deepEqual(statements, ['SELECT current_database() AS name']);
});

async function waitUntilBlocked(observer, pid) {
  const deadline = Date.now() + 4000;
  while (Date.now() < deadline) {
    const result = await observer.query('SELECT cardinality(pg_blocking_pids($1)) > 0 AS blocked', [pid]);
    if (result.rows[0].blocked) return;
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 25));
  }
  throw new Error('Expected transaction lock contention was not observed.');
}

async function assertNoStaleActive(client, campaign) {
  const result = await client.query(`SELECT count(*)::int AS count FROM fixture_run r
    JOIN fixture_campaign c ON c.id = r.campaign_id
    WHERE r.campaign_id = $1 AND r.phase_epoch < c.phase_epoch AND r.state = 'active'`, [campaign]);
  assert.equal(result.rows[0].count, 0, 'old-phase active run escaped chapter cutover');
}

test('cutover/admission locking experiment plus deliberate missing-lock negative control', { skip: !enabled, timeout: 45000 }, async (t) => {
  const envPath = join(root, '.env');
  if (existsSync(envPath)) process.loadEnvFile(envPath);
  const dev = process.env.DATABASE_URL;
  const source = parseDatabaseUrl(dev, 'dev');
  const name = `b5_test_cutover_${randomBytes(10).toString('hex')}`;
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
  const [admission, cutover, observer] = clients;
  try {
    await Promise.all(clients.map((client) => client.connect()));
    await Promise.all(clients.map((client) => verifyTarget(client, name)));
    for (const client of clients) await client.query("SET statement_timeout = '8s'");
    await observer.query('CREATE TABLE fixture_campaign (id text PRIMARY KEY, phase_epoch integer NOT NULL)');
    await observer.query('CREATE TABLE fixture_run (id text PRIMARY KEY, campaign_id text NOT NULL, phase_epoch integer NOT NULL, state text NOT NULL)');
    await observer.query("INSERT INTO fixture_campaign (id, phase_epoch) VALUES ('admit_first', 0), ('cutover_first', 0), ('negative', 0)");
    const admissionPid = (await admission.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    const cutoverPid = (await cutover.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;

    // Admission wins: hold the epoch lock; prove cutover is blocked before
    // committing the run. Once released, cutover sees/disposes that run.
    await admission.query('BEGIN');
    const firstEpoch = await admission.query("SELECT phase_epoch FROM fixture_campaign WHERE id = 'admit_first' FOR UPDATE");
    assert.equal(firstEpoch.rows[0].phase_epoch, 0);
    await cutover.query('BEGIN');
    const waitingCutover = cutover.query("UPDATE fixture_campaign SET phase_epoch = 1 WHERE id = 'admit_first'")
      .then((value) => ({ value }), (error) => ({ error }));
    await waitUntilBlocked(observer, cutoverPid);
    await admission.query("INSERT INTO fixture_run VALUES ('run_admitted', 'admit_first', 0, 'active')");
    await admission.query('COMMIT');
    const cutoverResult = await waitingCutover;
    if (cutoverResult.error) throw cutoverResult.error;
    await cutover.query("UPDATE fixture_run SET state = 'archive' WHERE campaign_id = 'admit_first' AND state = 'active'");
    await cutover.query('COMMIT');
    await assertNoStaleActive(observer, 'admit_first');
    assert.equal((await observer.query("SELECT state FROM fixture_run WHERE id = 'run_admitted'")).rows[0].state, 'archive');

    // Cutover wins: hold the same epoch row lock. The old-epoch admission
    // blocks, observes epoch 1 after commit and must not insert an old run.
    await cutover.query('BEGIN');
    await cutover.query("UPDATE fixture_campaign SET phase_epoch = 1 WHERE id = 'cutover_first'");
    await admission.query('BEGIN');
    const waitingAdmission = admission.query("SELECT phase_epoch FROM fixture_campaign WHERE id = 'cutover_first' FOR UPDATE")
      .then((value) => ({ value }), (error) => ({ error }));
    await waitUntilBlocked(observer, admissionPid);
    await cutover.query('COMMIT');
    const admissionResult = await waitingAdmission;
    if (admissionResult.error) throw admissionResult.error;
    assert.equal(admissionResult.value.rows[0].phase_epoch, 1);
    // Old expected epoch 0 is rejected: no insert is attempted.
    await admission.query('COMMIT');
    await assertNoStaleActive(observer, 'cutover_first');
    assert.equal((await observer.query("SELECT count(*)::int AS count FROM fixture_run WHERE campaign_id = 'cutover_first'")).rows[0].count, 0);

    // Negative control: no common epoch lock. Admission sees the pre-commit
    // epoch after cutover has already enumerated runs and inserts an old run.
    // This deliberately flawed order must violate the very same invariant.
    await cutover.query('BEGIN');
    const oldRuns = await cutover.query("SELECT id FROM fixture_run WHERE campaign_id = 'negative' AND state = 'active'");
    assert.equal(oldRuns.rowCount, 0);
    await cutover.query("UPDATE fixture_campaign SET phase_epoch = 1 WHERE id = 'negative'");
    await admission.query('BEGIN');
    const stale = await admission.query("SELECT phase_epoch FROM fixture_campaign WHERE id = 'negative'");
    assert.equal(stale.rows[0].phase_epoch, 0);
    await admission.query("INSERT INTO fixture_run VALUES ('run_stale', 'negative', 0, 'active')");
    await admission.query('COMMIT');
    await cutover.query('COMMIT');
    await assert.rejects(assertNoStaleActive(observer, 'negative'), /old-phase active run escaped chapter cutover/);
    t.diagnostic('Negative control detected an old-phase admission after cutover enumeration.');
  } finally {
    // Roll back only outstanding transactions on the isolated fixture clients.
    await Promise.allSettled(clients.map((client) => client.query('ROLLBACK')));
    await Promise.allSettled(clients.map((client) => client.end()));
  }
});
