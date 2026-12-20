import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { fixturePhase, fixtureRestoreArgs } from './backup-fixture-utils.mjs';

test('restore args explicitly select only a synthetically named target', () => {
  assert.deepEqual(fixtureRestoreArgs('b5_test_restore_0123456789abcdef', '/scratch/a.dump'), ['--no-owner','--no-privileges','--exit-on-error','--dbname','b5_test_restore_0123456789abcdef','/scratch/a.dump']);
  for (const target of ['b5_dev', 'b5_test_restore_0123456789abcdef\n', 'postgresql://u:secret@host/b5_dev']) assert.throws(() => fixtureRestoreArgs(target, '/scratch/a.dump'), TypeError);
});

test('diagnostics return only fixed nonsecret phase labels', () => {
  assert.equal(fixturePhase('restore'), 'restore');
  assert.equal(fixturePhase('postgresql://u:secret@host/b5_dev'), 'unclassified');
  assert.equal(fixturePhase(undefined), 'unclassified');
});

test('fixture rejects known development port with a sanitized diagnostic before any connection', () => {
  const file = join(dirname(fileURLToPath(import.meta.url)), 'backup-real-fixture.mjs');
  const secret = 'a'.repeat(64);
  const input = JSON.stringify({ port: 54329, marker: 'b'.repeat(32), password: secret, restore: 'b5_test_restore_0123456789abcdef' });
  const result = spawnSync(process.execPath, [file], { input, encoding: 'utf8', timeout: 10000 });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /stopped at input/);
  assert.doesNotMatch(result.stderr + result.stdout, new RegExp(secret));
});
