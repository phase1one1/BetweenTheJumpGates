import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import pg from 'pg';
import { planMissionRewind } from './mission-rewind-plan.mjs';

const backupDirectory = fileURLToPath(new URL('../../.toolchain/dev-sessions/', import.meta.url));

export async function rewindSortieMission(db, { save, world, mission, apply = false }) {
  assert.ok(save?.trim() && world?.trim() && mission?.trim(), 'Specify --save, --world and --mission.');
  let lockKey;
  let inTransaction = false;
  try {
    await db.query(apply ? 'BEGIN' : 'BEGIN READ ONLY');
    inTransaction = true;
    const catalog = await db.query('SELECT id,campaign FROM b5_server_world WHERE server_key=$1 AND name=$2'
      + (apply ? ' FOR SHARE' : ''), [save, world]);
    assert.equal(catalog.rowCount, 1, 'No unique world matched that exact Sortie save and world name.');
    const { id, campaign } = catalog.rows[0];
    assert.equal(campaign, id === 'main' ? save : 'w-' + id, 'The world catalog and save row identity do not agree.');

    if (apply) {
      const key = 'b5-pilot-roster:' + campaign;
      const { rows: [lock] } = await db.query(
        'SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS locked', [key]);
      assert.ok(lock.locked, 'The game host holds the world save lock. Have the owner stop it before applying.');
      lockKey = key;
    }

    const current = await db.query('SELECT payload FROM b5_lan_sortie WHERE campaign=$1'
      + (apply ? ' FOR UPDATE' : ''), [campaign]);
    assert.equal(current.rowCount, 1, 'The selected world has no save payload.');
    const original = current.rows[0].payload;
    const { next, report } = planMissionRewind(original, mission);
    const result = { ...report, save, world, applied: false };
    if (apply && report.changed) {
      mkdirSync(backupDirectory, { recursive: true });
      result.backup = join(backupDirectory, 'before-mission-rewind-' + randomUUID() + '.json');
      writeFileSync(result.backup, JSON.stringify(original), { flag: 'wx', mode: 0o600, flush: true });
      assert.deepEqual(JSON.parse(readFileSync(result.backup, 'utf8')), original, 'Backup verification failed.');
      const written = await db.query('UPDATE b5_lan_sortie SET payload=$2 WHERE campaign=$1 RETURNING payload',
        [campaign, next]);
      assert.equal(written.rowCount, 1, 'Expected exactly one updated world.');
      assert.deepEqual(written.rows[0].payload, next, 'Save write verification failed.');
      result.applied = true;
    }
    await db.query('COMMIT');
    inTransaction = false;
    if (result.applied) {
      const persisted = await db.query('SELECT payload FROM b5_lan_sortie WHERE campaign=$1', [campaign]);
      assert.deepEqual(persisted.rows[0]?.payload, next, 'Could not confirm the committed save state.');
    }
    return result;
  } finally {
    try {
      if (inTransaction) await db.query('ROLLBACK');
    } finally {
      if (lockKey) await db.query('SELECT pg_advisory_unlock(hashtextextended($1,0))', [lockKey]);
    }
  }
}

async function main() {
  const { values } = parseArgs({ options: {
    save: { type: 'string' }, world: { type: 'string' }, mission: { type: 'string' },
    apply: { type: 'boolean' }, help: { type: 'boolean' },
  } });
  if (values.help) {
    console.log('Usage: rewind-sortie-mission.mjs --save NAME --world NAME --mission 2.3 [--apply]');
    console.log('Without --apply, the operation is read-only.');
    return;
  }
  assert.ok(values.save?.trim() && values.world?.trim() && values.mission?.trim(), 'Specify --save, --world and --mission.');
  const connectionString = process.env.B5_PILOT_DATABASE_URL || process.env.DATABASE_URL;
  assert.ok(connectionString && ['localhost', '127.0.0.1', '[::1]'].includes(new URL(connectionString).hostname),
    'Load this project’s local PostgreSQL settings with --env-file=.env.');
  const db = new pg.Client({ connectionString, connectionTimeoutMillis: 4000, statement_timeout: 10000 });
  try {
    await db.connect();
    console.log(JSON.stringify(await rewindSortieMission(db, values), null, 2));
  } finally {
    await db.end();
  }
}

if (import.meta.main) main().catch(error => {
  console.error(error.code === 'ERR_ASSERTION' || error.code?.startsWith('ERR_') ? error.message
    : error.code ?? error.message);
  process.exitCode = 1;
});
