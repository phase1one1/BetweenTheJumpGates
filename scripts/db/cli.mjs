import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertMigrationExecutionSafe, createTestDatabase, parseDatabaseUrl, readMigrations, validatePair } from './core.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const command = process.argv[2];
if (!['migrate:dev', 'migrate:test', 'create:test'].includes(command) || process.argv.length !== 3) {
  console.error('Usage: node scripts/db/cli.mjs migrate:dev|migrate:test|create:test');
  process.exit(2);
}
try {
  const envPath = join(root, '.env');
  if (existsSync(envPath)) {
    if (typeof process.loadEnvFile !== 'function') throw new Error('This script requires Node with process.loadEnvFile support.');
    process.loadEnvFile(envPath);
  }
  const dev = process.env.DATABASE_URL;
  const test = process.env.B5_TEST_DATABASE_URL;
  const selected = command === 'migrate:dev' ? parseDatabaseUrl(dev, 'dev') : validatePair(dev, test).target;
  const connection = command === 'create:test' ? dev : selected.url.toString();
  const migrations = command === 'create:test' ? null : await readMigrations(join(root, 'scripts/db/migrations'));
  if (migrations !== null) {
    assertMigrationExecutionSafe(migrations);
    console.log('No migrations to apply; database was not contacted.');
    process.exit(0);
  }
  let Client;
  try { ({ Client } = await import('pg')); }
  catch { throw new Error('PostgreSQL driver pg is not installed; install the coordinator-approved pinned dependency first.'); }
  const client = new Client({ connectionString: connection, connectionTimeoutMillis: 5000 });
  try {
    await client.connect();
    await createTestDatabase(client, selected.name);
    console.log(`Created isolated database ${selected.name}. No database was reset.`);
  } finally { await client.end(); }
} catch (error) {
  // Driver errors can contain connection details; only show its code, not credentials.
  console.error(error.code ? `Database operation failed (${error.code}).` : `Database operation failed: ${error.message}`);
  process.exit(1);
}
