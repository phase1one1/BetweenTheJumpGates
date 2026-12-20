import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, readFile, readdir, rename, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import { createBackup, postgresEnvironment } from './backup.mjs';

test('only a loopback development target is allowed and inherited libpq overrides are removed', () => {
  const env = postgresEnvironment({ PATH: 'safe', PGHOSTADDR: 'evil', PGOPTIONS: 'bad' }, 'postgresql://user:secret@127.0.0.1:54329/b5_dev');
  assert.equal(env.PGHOST, '127.0.0.1');
  assert.equal(env.PGDATABASE, 'b5_dev');
  assert.equal(env.PGPASSWORD, 'secret');
  assert.equal(env.PGHOSTADDR, undefined);
  assert.equal(env.PGOPTIONS, undefined);
  assert.throws(() => postgresEnvironment({}, 'postgresql://user:secret@otherhost/b5_dev'));
  assert.throws(() => postgresEnvironment({}, 'postgresql://user:secret@127.0.0.1/production'));
});

function fakeSpawn(calls, failedCommand) {
  return (command, args, options) => {
    calls.push({ command, args, options });
    const child = new EventEmitter();
    if (command === 'pg_dump') child.stdout = Readable.from([Buffer.from('fake archive')]);
    setImmediate(() => child.emit('close', command === failedCommand ? 1 : 0, null));
    return child;
  };
}

test('rejects malformed suffixes before spawning or creating backup artifacts', async () => {
  const workspaceRoot = await mkdtemp(join(tmpdir(), 'b5-backup-test-'));
  const calls = [];
  for (const suffix of ['0123456789abcdef\n', '0123456789abcdef\r', '0123456789abcdeg', 123]) {
    await assert.rejects(createBackup({ workspaceRoot, env: {}, spawnProcess: fakeSpawn(calls), suffix }), /Invalid backup suffix/);
  }
  assert.deepEqual(calls, []);
  assert.deepEqual(await readdir(workspaceRoot), []);
});

test('verified archive has a hash manifest, excludes credentials from arguments and cannot overwrite', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'b5-backup-test-'));
  const calls = [];
  const options = { workspaceRoot: dir, env: { PGPASSWORD: 'secret' }, spawnProcess: fakeSpawn(calls), now: new Date('2026-01-01T00:00:00Z'), suffix: '0123456789abcdef' };
  const { path, manifest } = await createBackup(options);
  assert.equal((await readFile(path)).toString(), 'fake archive');
  assert.equal(manifest.bytes, 12);
  assert.match(manifest.sha256, /^[a-f0-9]{64}$/);
  assert.match(manifest.verification, /restore and application consistency not tested/);
  assert.equal(JSON.stringify(calls.map((call) => call.args)).includes('secret'), false);
  assert.equal((await readdir(join(dir, 'backups'))).length, 2);
  await assert.rejects(createBackup(options), /EEXIST/);
  assert.equal((await readFile(path)).toString(), 'fake archive');
});

test('failed catalog check leaves archive but never writes a verified manifest', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'b5-backup-test-'));
  await assert.rejects(createBackup({ workspaceRoot: dir, env: {}, spawnProcess: fakeSpawn([], 'pg_restore'), suffix: '0123456789abcdef' }), /not verified/);
  const entries = await readdir(join(dir, 'backups'));
  assert.equal(entries.length, 1);
  assert.match(entries[0], /\.dump$/);
});

test('archive modified during catalog verification is retained without a verified manifest', async () => {
  const workspaceRoot = await mkdtemp(join(tmpdir(), 'b5-backup-test-'));
  const spawnProcess = (command, args) => {
    const child = new EventEmitter();
    if (command === 'pg_dump') {
      child.stdout = Readable.from([Buffer.from('fake archive')]);
      setImmediate(() => child.emit('close', 0, null));
    } else {
      setImmediate(async () => {
        await writeFile(args[1], 'replacement archive');
        child.emit('close', 0, null);
      });
    }
    return child;
  };
  await assert.rejects(createBackup({ workspaceRoot, env: {}, spawnProcess, suffix: '0123456789abcdef' }), /Archive changed during catalog verification/);
  const entries = await readdir(join(workspaceRoot, 'backups'));
  assert.equal(entries.length, 1);
  assert.match(entries[0], /\.dump$/);
  assert.equal(await readFile(join(workspaceRoot, 'backups', entries[0]), 'utf8'), 'replacement archive');
});

test('same-bytes archive replacement during verification is not accepted', async () => {
  const workspaceRoot = await mkdtemp(join(tmpdir(), 'b5-backup-test-'));
  const spawnProcess = (command, args) => {
    const child = new EventEmitter();
    if (command === 'pg_dump') {
      child.stdout = Readable.from([Buffer.from('fake archive')]);
      setImmediate(() => child.emit('close', 0, null));
    } else {
      setImmediate(async () => {
        await rename(args[1], `${args[1]}.preserved`);
        await writeFile(args[1], 'fake archive');
        child.emit('close', 0, null);
      });
    }
    return child;
  };
  await assert.rejects(createBackup({ workspaceRoot, env: {}, spawnProcess, suffix: '0123456789abcdef' }), /Archive file identity changed/);
  const entries = await readdir(join(workspaceRoot, 'backups'));
  assert.equal(entries.length, 2);
  assert.ok(entries.some(entry => entry.endsWith('.dump.preserved')));
  assert.ok(entries.every(entry => !entry.endsWith('.json')));
});

test('refuses symlinked backup directory before spawning processes', { skip: process.platform === 'win32' }, async () => {
  const workspaceRoot = await mkdtemp(join(tmpdir(), 'b5-backup-test-'));
  const external = await mkdtemp(join(tmpdir(), 'b5-backup-outside-'));
  await symlink(external, join(workspaceRoot, 'backups'), 'dir');
  const calls = [];
  await assert.rejects(createBackup({ workspaceRoot, env: {}, spawnProcess: fakeSpawn(calls), suffix: '0123456789abcdef' }), /real directory/);
  assert.deepEqual(calls, []);
  assert.deepEqual(await readdir(external), []);
});

test('timed-out dump is terminated and leaves no verified manifest', async () => {
  const workspaceRoot = await mkdtemp(join(tmpdir(), 'b5-backup-test-'));
  const child = new EventEmitter();
  child.pid = 1;
  child.exitCode = null;
  child.signalCode = null;
  child.stdout = new Readable({ read() {} });
  const signals = [];
  child.kill = (signal) => {
    signals.push(signal);
    child.signalCode = signal;
    child.stdout.destroy();
    setImmediate(() => child.emit('close', null, signal));
  };
  await assert.rejects(createBackup({ workspaceRoot, env: {}, spawnProcess: () => child, suffix: '0123456789abcdef', dumpTimeoutMs: 20 }), /not verified/);
  assert.deepEqual(signals, ['SIGTERM']);
  assert.equal((await readdir(join(workspaceRoot, 'backups'))).length, 1);
});

test('timed-out catalog verification is terminated and leaves no manifest', async () => {
  const workspaceRoot = await mkdtemp(join(tmpdir(), 'b5-backup-test-'));
  const signals = [];
  const spawnProcess = (command) => {
    const child = new EventEmitter();
    child.pid = 1;
    child.exitCode = null;
    child.signalCode = null;
    if (command === 'pg_dump') {
      child.stdout = Readable.from([Buffer.from('fake archive')]);
      setImmediate(() => { child.exitCode = 0; child.emit('close', 0, null); });
    } else {
      child.kill = (signal) => {
        signals.push(signal);
        child.signalCode = signal;
        setImmediate(() => child.emit('close', null, signal));
      };
    }
    return child;
  };
  await assert.rejects(createBackup({ workspaceRoot, env: {}, spawnProcess, suffix: '0123456789abcdef', restoreTimeoutMs: 20 }), /not verified/);
  assert.deepEqual(signals, ['SIGTERM']);
  assert.equal((await readdir(join(workspaceRoot, 'backups'))).length, 1);
});
