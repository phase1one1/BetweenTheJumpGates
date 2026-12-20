// Child process for the isolated crash-boundary experiment only.
import { Client } from 'pg';
import { parseDatabaseUrl } from '../core.mjs';

const mode = process.env.B5_CRASH_MODE;
if (!process.send || !['before', 'after'].includes(mode) || !process.env.B5_EXPERIMENT_DATABASE_URL) {
  console.error('This worker requires the isolated parent harness.');
  process.exit(2);
}
const target = parseDatabaseUrl(process.env.B5_EXPERIMENT_DATABASE_URL, 'test');
if (!/^b5_test_outbox_[a-f0-9]{20}$/.test(target.name)) {
  console.error('Worker target must be a unique outbox experiment database.');
  process.exit(2);
}
const client = new Client({ connectionString: target.url.toString(), connectionTimeoutMillis: 5000, query_timeout: 10000 });
try {
  await client.connect();
  if ((await client.query('SELECT current_database() AS name')).rows[0].name !== target.name) throw new Error('Unexpected database');
  await client.query("SET statement_timeout = '8s'");
  await client.query('BEGIN');
  const operation = mode === 'before' ? 'op_before' : 'op_after';
  const delta = mode === 'before' ? 10 : 5;
  await client.query('INSERT INTO fixture_operation (id, delta) VALUES ($1, $2)', [operation, delta]);
  await client.query('UPDATE fixture_wallet SET balance = balance + $1 WHERE id = $2', [delta, 'pilot']);
  await client.query('INSERT INTO fixture_outbox (operation_id) VALUES ($1)', [operation]);
  if (mode === 'after') await client.query('COMMIT');
  // IPC acknowledges the boundary only; this is not an outbox delivery.
  process.send({ phase: mode });
  // Parent terminates this process at the acknowledged boundary.
  await new Promise(() => {});
} catch (error) {
  console.error(`Fixture worker failed (${error.code || 'internal error'}).`);
  process.exitCode = 1;
  await client.end();
}
