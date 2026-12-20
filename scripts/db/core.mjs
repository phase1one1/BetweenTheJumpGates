import { createHash } from 'node:crypto';
import { lstat, readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

// Development tooling intentionally refuses remote and arbitrary database targets.
export function parseDatabaseUrl(value, kind) {
  if (!value) throw new Error(`Missing ${kind === 'test' ? 'B5_TEST_DATABASE_URL' : 'DATABASE_URL'}.`);
  let url;
  try { url = new URL(value); } catch { throw new Error('Invalid database URL.'); }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {
    throw new Error('Development database URL must use PostgreSQL on loopback.');
  }
  if (url.search || url.hash || !url.username) throw new Error('Database URL must include a user and no query or fragment.');
  const name = url.pathname.slice(1);
  if (kind === 'dev' ? name !== 'b5_dev' : !/^b5_test_[a-z0-9_]{1,40}$/.test(name)) {
    throw new Error(kind === 'dev' ? 'Development database must be named b5_dev.' : 'Test database name must match b5_test_[a-z0-9_]+.');
  }
  return { url, name };
}

export function validatePair(dev, test) {
  const source = parseDatabaseUrl(dev, 'dev');
  const target = parseDatabaseUrl(test, 'test');
  for (const property of ['hostname', 'port', 'username', 'password']) {
    if (source.url[property] !== target.url[property]) throw new Error('Development and test URLs must use the same host, port and credentials.');
  }
  return { source, target };
}

export async function readMigrations(dir) {
  const files = (await readdir(dir)).filter((name) => name.endsWith('.sql')).sort();
  const migrations = [];
  const ordinals = new Set();
  for (const name of files) {
    if (!/^\d{4}_[a-z0-9_]+\.sql$/.test(name)) throw new Error(`Invalid migration filename: ${name}`);
    const ordinal = name.slice(0, 4);
    if (ordinals.has(ordinal)) throw new Error(`Duplicate migration ordinal: ${ordinal}`);
    ordinals.add(ordinal);
    const path = join(dir, name);
    const entry = await lstat(path);
    if (!entry.isFile() || entry.isSymbolicLink()) throw new Error(`Migration must be a regular non-symlink file: ${name}`);
    const sql = await readFile(path, 'utf8');
    migrations.push({ name, sql, hash: createHash('sha256').update(sql).digest('hex') });
  }
  return migrations;
}

// Normal CLI migrations stay disabled until transaction-control enforcement is
// designed. applyMigrations below remains available for isolated fixtures only.
export function assertMigrationExecutionSafe(migrations) {
  if (!Array.isArray(migrations) || migrations.length !== 0) {
    throw new Error('Nonempty migrations are disabled until transaction-control safety is enforced.');
  }
}

// Caller owns the client. Atomicity assumes trusted migration SQL does not
// change transaction boundaries; that restriction is not yet enforced here.
export async function applyMigrations(client, expectedDatabase, migrations) {
  const actual = await client.query('SELECT current_database() AS name');
  if (actual.rows[0]?.name !== expectedDatabase) throw new Error('Connected database does not match the selected target.');
  // The current scaffold and its fixture checks use public. Refuse unexpected
  // resolution rather than silently creating a separate migration ledger.
  // This is a tool constraint, not an approved campaign schema policy.
  const path = await client.query('SELECT current_schema() AS schema, current_schemas(true)::text[] AS schemas');
  if (path.rows[0]?.schema !== 'public' || JSON.stringify(path.rows[0]?.schemas) !== JSON.stringify(['pg_catalog', 'public'])) {
    throw new Error('Migration search path must resolve only to pg_catalog and public.');
  }
  await client.query('BEGIN');
  try {
    await client.query('SELECT pg_advisory_xact_lock($1)', [741592103]);
    await client.query('CREATE TABLE IF NOT EXISTS public.b5_schema_migrations (name text PRIMARY KEY, sha256 text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())');
    const history = await client.query('SELECT name, sha256 FROM public.b5_schema_migrations ORDER BY name');
    const existing = new Map(history.rows.map((row) => [row.name, row.sha256]));
    for (const [index, [name, hash]] of [...existing].entries()) {
      if (migrations[index]?.name !== name || migrations[index]?.hash !== hash) {
        throw new Error(`Applied migration missing or changed: ${name}`);
      }
    }
    const applied = [];
    for (const migration of migrations) {
      if (existing.has(migration.name)) continue;
      await client.query(migration.sql);
      await client.query('INSERT INTO public.b5_schema_migrations (name, sha256) VALUES ($1, $2)', [migration.name, migration.hash]);
      applied.push(migration.name);
    }
    await client.query('COMMIT');
    return applied;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

export async function createTestDatabase(client, name) {
  if (!/^b5_test_[a-z0-9_]{1,40}$/.test(name)) throw new Error('Invalid test database name.');
  const current = await client.query('SELECT current_database() AS name');
  if (current.rows[0]?.name !== 'b5_dev') throw new Error('Test creation must connect to b5_dev.');
  const result = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
  if (result.rowCount) throw new Error('Test database already exists; it was not modified.');
  // Name has already been restricted to lower-case ASCII, digits and underscores.
  await client.query(`CREATE DATABASE "${name}"`);
}
