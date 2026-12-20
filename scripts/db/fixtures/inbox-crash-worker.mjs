// Isolated fixture only. The parent kills this process after the indicated commit.
import { Client } from 'pg';
import { parseDatabaseUrl } from '../core.mjs';

const mode = process.env.B5_INBOX_MODE;
if (!process.send || !['atomic', 'broken'].includes(mode) || !process.env.B5_EXPERIMENT_DATABASE_URL) process.exit(2);
const target = parseDatabaseUrl(process.env.B5_EXPERIMENT_DATABASE_URL, 'test');
if (!/^b5_test_inbox_[a-f0-9]{20}$/.test(target.name)) process.exit(2);
const db = new Client({ connectionString: target.url.toString(), connectionTimeoutMillis: 5000, query_timeout: 10000 });
try {
  await db.connect();
  if ((await db.query('SELECT current_database() AS name')).rows[0].name !== target.name) throw new Error('Wrong database');
  await db.query("SET statement_timeout = '8s'");
  if (mode === 'atomic') {
    await db.query('BEGIN');
    await db.query("INSERT INTO fixture_applied VALUES ('atomic')");
    await db.query("UPDATE fixture_projection SET value = value + 1 WHERE id = 'atomic'");
    await db.query('COMMIT');
  } else {
    // Deliberately incorrect: effect commits before the deduplication marker.
    await db.query("UPDATE fixture_projection SET value = value + 1 WHERE id = 'broken'");
  }
  process.send({ phase: mode });
  await new Promise(() => {});
} catch (error) {
  console.error(`Fixture worker failed (${error.code || 'internal error'}).`);
  process.exitCode = 1;
  await db.end();
}
