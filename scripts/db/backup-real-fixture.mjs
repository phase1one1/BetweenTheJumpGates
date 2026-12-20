// Controlled synthetic-fixture harness only; receives fresh fixture secrets on stdin.
// Never prints credentials or driver diagnostics and refuses the known dev port.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { copyFile, lstat, mkdtemp, open, readFile, realpath } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createBackup, postgresEnvironment } from './backup.mjs';
import { fixturePhase, fixtureRestoreArgs } from './backup-fixture-utils.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
let phase = 'input';
try {
  let raw = '';
  for await (const chunk of process.stdin) { raw += chunk; if (raw.length > 4096) throw new Error('oversized input'); }
  const input = JSON.parse(raw);
  if (!Number.isInteger(input.port) || input.port < 1024 || input.port > 65535 || input.port === 54329 ||
      !/^[a-f0-9]{32}$/.test(input.marker) || !/^[a-f0-9]{64}$/.test(input.password) ||
      !/^b5_test_restore_[a-f0-9]{16}$/.test(input.restore)) throw new Error('invalid fixture input');
  const toolchain = join(root, '.toolchain');
  phase = 'scratch';
  if ((await lstat(toolchain)).isSymbolicLink() || await realpath(toolchain) !== toolchain) throw new Error('unsafe toolchain');
  const scratch = await mkdtemp(join(toolchain, '.backup-real-fixture-'));
  if (!(await realpath(scratch)).startsWith(`${toolchain}/`)) throw new Error('unsafe scratch');
  console.log(`Retained synthetic backup scratch: ${scratch}`);
  const runtime = join(toolchain, 'postgresql-client-17.12-linux-x64');
  const bin = join(runtime, 'client/usr/lib/postgresql/17/bin');
  const lib = join(runtime, 'libpq/usr/lib/x86_64-linux-gnu');
  const sourceUrl = `postgresql://b5fixtureowner:${input.password}@127.0.0.1:${input.port}/b5_dev`;
  const env = postgresEnvironment(process.env, sourceUrl);
  env.PATH = `${bin}:${process.env.PATH || ''}`;
  env.LD_LIBRARY_PATH = lib;
  function execute(command, args, extra = {}) {
    const result = spawnSync(join(bin, command), args, { env: { ...env, ...extra }, encoding: 'utf8', timeout: 30000, windowsHide: true });
    if (result.error || result.status !== 0) throw new Error(`${command} failed`);
    return result.stdout.trim();
  }
  phase = 'client_versions';
  for (const command of ['pg_dump', 'pg_restore', 'psql']) {
    if (!new RegExp(`^${command} \\(PostgreSQL\\) 17\\.12(?:\\s|$)`).test(execute(command, ['--version']))) throw new Error('client version mismatch');
  }
  const identity = "SELECT current_database(), current_user, current_setting('server_version_num'), pg_catalog.shobj_description(r.oid, 'pg_authid') FROM pg_catalog.pg_roles r WHERE r.rolname = current_user";
  function verifyIdentity(database) {
    const result = execute('psql', ['-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', identity], { PGDATABASE: database });
    if (result !== `${database}|b5fixtureowner|170012|${input.marker}`) throw new Error('fixture identity mismatch');
  }
  const rowsSql = "SELECT string_agg(id::text || ':' || value, ',' ORDER BY id) FROM public.fixture_backup_rows";
  phase = 'source_identity';
  verifyIdentity('b5_dev');
  if (execute('psql', ['-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', rowsSql]) !== '1:alpha,2:beta') throw new Error('source data mismatch');
  phase = 'restore_identity';
  verifyIdentity(input.restore);
  if (execute('psql', ['-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', "SELECT pg_catalog.to_regclass('public.fixture_backup_rows') IS NULL"], { PGDATABASE: input.restore }) !== 't') throw new Error('restore target not empty');
  phase = 'backup';
  const { path, manifest } = await createBackup({ workspaceRoot: scratch, env, dumpTimeoutMs: 30000, restoreTimeoutMs: 30000 });
  phase = 'manifest';
  const bytes = await readFile(path);
  if (bytes.length !== manifest.bytes || createHash('sha256').update(bytes).digest('hex') !== manifest.sha256) throw new Error('archive manifest mismatch');
  phase = 'post_backup_identity';
  verifyIdentity('b5_dev');
  verifyIdentity(input.restore);
  phase = 'restore';
  execute('pg_restore', fixtureRestoreArgs(input.restore, path), { PGDATABASE: input.restore });
  verifyIdentity(input.restore);
  phase = 'restored_rows';
  if (execute('psql', ['-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', rowsSql], { PGDATABASE: input.restore }) !== '1:alpha,2:beta') throw new Error('restored data mismatch');
  phase = 'corrupt_control';
  const corrupt = join(scratch, 'corrupted-copy.dump');
  await copyFile(path, corrupt, 1); // exclusive fixture-only copy
  const file = await open(corrupt, 'r+');
  try { await file.write(Buffer.from('BROKEN'), 0, 6, 0); } finally { await file.close(); }
  const rejected = spawnSync(join(bin, 'pg_restore'), ['--list', corrupt], { env, encoding: 'utf8', timeout: 30000 });
  if (rejected.error || rejected.status === 0) throw new Error('corrupt archive was not rejected');
  console.log('Actual createBackup, archive digest, synthetic restore and corrupted-copy rejection passed.');
} catch {
  console.error(`Synthetic backup fixture stopped at ${fixturePhase(phase)}; inspect retained artifacts without exposing credentials.`);
  process.exitCode = 1;
}
