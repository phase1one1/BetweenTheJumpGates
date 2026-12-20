// Development backup prototype: pg_dump custom archive + pg_restore catalog check.
// This is not a restore test and is not production-ready. It never drops data.
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { lstat, mkdir, open, realpath, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseDatabaseUrl } from './core.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export function postgresEnvironment(base, connectionString) {
  const { url } = parseDatabaseUrl(connectionString, 'dev');
  // libpq environment variables can override a connection; clear inherited PG settings.
  const env = Object.fromEntries(Object.entries(base).filter(([key]) => !/^PG/i.test(key)));
  Object.assign(env, {
    PGHOST: url.hostname.replace(/^\[|\]$/g, ''),
    PGPORT: url.port || '5432',
    PGDATABASE: 'b5_dev',
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGCONNECT_TIMEOUT: '5',
  });
  return env;
}

function stopChild(child, graceMs) {
  if (!child || child.exitCode != null || child.signalCode != null || !child.pid) return;
  try { child.kill('SIGTERM'); } catch { return; }
  const timer = setTimeout(() => {
    if (child.exitCode == null && child.signalCode == null) {
      try { child.kill('SIGKILL'); } catch { /* The process may have already exited. */ }
    }
  }, graceMs);
  timer.unref();
  child.once('close', () => clearTimeout(timer));
}

function commandStatus(child, name, timeoutMs, graceMs) {
  return new Promise((resolveStatus, reject) => {
    const timer = setTimeout(() => {
      stopChild(child, graceMs);
      reject(new Error(`${name} timed out.`));
    }, timeoutMs);
    timer.unref();
    child.once('error', () => { clearTimeout(timer); reject(new Error(`${name} could not start.`)); });
    child.once('close', (code, signal) => {
      clearTimeout(timer);
      if (code === 0) resolveStatus();
      else reject(new Error(`${name} failed (${signal || `exit ${code}`}).`));
    });
  });
}

async function sha256File(path) {
  const hash = createHash('sha256');
  let size = 0;
  for await (const chunk of createReadStream(path)) { size += chunk.length; hash.update(chunk); }
  return { sha256: hash.digest('hex'), bytes: size };
}

export async function createBackup({ workspaceRoot, env, spawnProcess = spawn, now = new Date(), suffix = randomBytes(8).toString('hex'),
  dumpTimeoutMs = 15 * 60 * 1000, restoreTimeoutMs = 2 * 60 * 1000, shutdownGraceMs = 5000 }) {
  if (typeof suffix !== 'string' || !/^[a-f0-9]{16}(?![\s\S])/.test(suffix)) throw new Error('Invalid backup suffix.');
  // Only the direct backups directory within the canonical workspace is allowed.
  const canonicalRoot = await realpath(workspaceRoot);
  const backupDir = join(canonicalRoot, 'backups');
  try { await mkdir(backupDir, { mode: 0o700 }); }
  catch (error) { if (error.code !== 'EEXIST') throw error; }
  const directory = await lstat(backupDir);
  if (directory.isSymbolicLink() || !directory.isDirectory() || await realpath(backupDir) !== backupDir) {
    throw new Error('Backup directory must be a real directory directly inside the workspace.');
  }
  async function checkDirectory() {
    const current = await lstat(backupDir);
    if (current.isSymbolicLink() || !current.isDirectory() || current.dev !== directory.dev || current.ino !== directory.ino || await realpath(backupDir) !== backupDir) {
      throw new Error('Backup directory changed during the operation.');
    }
  }
  const stamp = now.toISOString().replace(/[:.]/g, '-');
  const name = `b5-dev-${stamp}-${suffix}.dump`;
  const path = join(backupDir, name);
  // Exclusive creation ensures this process cannot overwrite an existing backup.
  const handle = await open(path, 'wx', 0o600);
  let archiveIdentity;
  try { archiveIdentity = await handle.stat(); }
  catch (error) { await handle.close(); throw error; }
  async function checkArchiveIdentity() {
    const current = await lstat(path);
    if (current.isSymbolicLink() || !current.isFile() || current.dev !== archiveIdentity.dev || current.ino !== archiveIdentity.ino) {
      throw new Error('Archive file identity changed during the operation.');
    }
  }
  let destination;
  let dump;
  let restore;
  try {
    destination = handle.createWriteStream();
    dump = spawnProcess('pg_dump', ['--format=custom', '--no-owner', '--no-privileges'], { env, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
    await Promise.all([commandStatus(dump, 'pg_dump', dumpTimeoutMs, shutdownGraceMs), pipeline(dump.stdout, destination)]);
    await checkDirectory();
    await checkArchiveIdentity();
    const beforeVerification = await sha256File(path);
    restore = spawnProcess('pg_restore', ['--list', path], { env, stdio: ['ignore', 'ignore', 'ignore'], windowsHide: true });
    await commandStatus(restore, 'pg_restore catalog verification', restoreTimeoutMs, shutdownGraceMs);
    await checkArchiveIdentity();
    const digest = await sha256File(path);
    if (digest.sha256 !== beforeVerification.sha256 || digest.bytes !== beforeVerification.bytes) {
      throw new Error('Archive changed during catalog verification.');
    }
    await checkDirectory();
    await checkArchiveIdentity();
    const manifest = { formatVersion: 1, createdAt: now.toISOString(), database: 'b5_dev', archive: name, ...digest,
      verification: 'pg_restore --list succeeded; restore and application consistency not tested' };
    await writeFile(`${path}.json`, `${JSON.stringify(manifest, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
    return { path, manifest };
  } catch (error) {
    destination?.destroy();
    stopChild(dump, shutdownGraceMs);
    stopChild(restore, shutdownGraceMs);
    await handle.close().catch(() => {});
    // Retain incomplete artifacts for inspection; no deletion or reset is performed.
    throw new Error(`Backup not verified. Artifact retained at ${path}. ${error.message}`);
  }
}

async function main() {
  if (process.argv.length !== 2) throw new Error('Usage: node scripts/db/backup.mjs');
  const envPath = join(root, '.env');
  if (existsSync(envPath)) process.loadEnvFile(envPath);
  const env = postgresEnvironment(process.env, process.env.DATABASE_URL);
  for (const command of ['pg_dump', 'pg_restore']) {
    const result = spawnSync(command, ['--version'], { stdio: 'ignore', timeout: 5000, windowsHide: true });
    if (result.status !== 0) throw new Error(`${command} is not available on PATH; install compatible PostgreSQL client tools first.`);
  }
  const { path, manifest } = await createBackup({ workspaceRoot: root, env });
  console.log(`Backup saved: ${path}`);
  console.log(`SHA-256: ${manifest.sha256}; ${manifest.bytes} bytes. Catalog readable; restore not tested.`);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch((error) => { console.error(`Backup failed: ${error.message}`); process.exitCode = 1; });
}
