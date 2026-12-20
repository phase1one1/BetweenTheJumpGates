// Isolated fault injection; no PostgreSQL process or campaign data is accessed.
import assert from 'node:assert/strict';
import { mkdtemp, open, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createBackup } from './backup.mjs';

test('stream construction failure closes the archive handle and retains an unverified artifact', async () => {
  const root = await mkdtemp(join(tmpdir(), 'b5-backup-stream-test-'));
  const probe = await open(join(root, 'probe'), 'wx');
  const prototype = Object.getPrototypeOf(probe);
  await probe.close();
  const originalCreate = prototype.createWriteStream;
  let failedHandle;
  let spawned = false;
  prototype.createWriteStream = function () { failedHandle = this; throw new Error('injected stream construction failure'); };
  try {
    await assert.rejects(createBackup({ workspaceRoot: root, env: {}, suffix: '0123456789abcdef', spawnProcess: () => { spawned = true; } }), /Backup not verified.*injected stream construction failure/);
    assert.equal(failedHandle.fd, -1);
    assert.equal(spawned, false);
    const entries = await readdir(join(root, 'backups'));
    assert.equal(entries.length, 1);
    assert.match(entries[0], /\.dump$/);
  } finally {
    prototype.createWriteStream = originalCreate;
  }
});
