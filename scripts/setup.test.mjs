// Isolated provisioning fixtures; no project dependencies or services are modified.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, renameSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { arch, platform, tmpdir } from 'node:os';
import { dirname, join, delimiter } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { fingerprint } from './install-state.mjs';

const windows = platform() === 'win32';
const sourceDir = dirname(fileURLToPath(import.meta.url));

function fixture({ launcher = 'pnpm', version = '11.25.0', existingEnv } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'b5-setup-test-'));
  const scripts = join(dir, 'scripts');
  const bin = join(dir, 'bin');
  mkdirSync(scripts);
  mkdirSync(bin);
  for (const file of ['setup.mjs', 'install-state.mjs', 'check-install.mjs']) copyFileSync(join(sourceDir, file), join(scripts, file));
  const nodeVersion = process.versions.node;
  const major = Number(nodeVersion.split('.')[0]);
  writeFileSync(join(dir, '.nvmrc'), `${nodeVersion}\n`);
  writeFileSync(join(dir, '.env.example'), 'CONFIG=default\n');
  if (existingEnv !== undefined) writeFileSync(join(dir, '.env'), existingEnv);
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ packageManager: 'pnpm@11.25.0', engines: { node: `>=${nodeVersion} <${major + 1}` } }));
  writeFileSync(join(dir, 'pnpm-lock.yaml'), 'lockfileVersion: 9\n');
  writeFileSync(join(dir, 'pnpm-workspace.yaml'), 'packages: []\n');
  const command = join(bin, windows ? `${launcher}.cmd` : launcher);
  const script = windows
    ? '@echo off\r\nif "%1"=="--version" goto version\r\nif "%2"=="--version" goto version\r\necho %*>>"%B5_TEST_LOG%"\r\nif "%B5_FAKE_FAIL%"=="1" exit /b 1\r\nexit /b 0\r\n:version\r\necho %B5_FAKE_VERSION%\r\nexit /b 0\r\n'
    : '#!/bin/sh\nif [ "$1" = "--version" ] || { [ "$1" = pnpm ] && [ "${2:-}" = "--version" ]; }; then printf "%s\\n" "$B5_FAKE_VERSION"; else printf "%s\\n" "$*" >> "$B5_TEST_LOG"; [ "${B5_FAKE_FAIL:-0}" != 1 ]; fi\n';
  writeFileSync(command, script);
  if (!windows) chmodSync(command, 0o755);
  const log = join(dir, 'install.log');
  const systemPath = windows ? join(process.env.SystemRoot || 'C:\\Windows', 'System32') : '';
  const env = { ...process.env, PATH: [bin, systemPath].filter(Boolean).join(delimiter), B5_TEST_LOG: log, B5_FAKE_VERSION: version };
  const run = (...args) => spawnSync(process.execPath, [join(scripts, 'setup.mjs'), ...args], { cwd: dir, env, encoding: 'utf8' });
  const check = () => spawnSync(process.execPath, [join(scripts, 'check-install.mjs')], { cwd: dir, env, encoding: 'utf8' });
  return { dir, run, check, log, env };
}

test('fresh install uses frozen lockfile and repeat preserves local configuration', () => {
  const { dir, run, check, log } = fixture();
  assert.notEqual(check().status, 0);
  const first = run('--install');
  assert.equal(first.status, 0, first.stderr);
  assert.equal(check().status, 0);
  assert.equal(readFileSync(join(dir, '.env'), 'utf8'), 'CONFIG=default\n');
  writeFileSync(join(dir, '.env'), 'CONFIG=personal\n');
  const repeat = run('--install');
  assert.equal(repeat.status, 0, repeat.stderr);
  assert.equal(readFileSync(join(dir, '.env'), 'utf8'), 'CONFIG=personal\n');
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'node_modules', '.b5-install-platform'), 'utf8')), {
    markerVersion: 2, platform: platform(), arch: arch(), node: process.versions.node, modulesAbi: process.versions.modules,
  });
  assert.deepEqual(readFileSync(log, 'utf8').trim().split(/\r?\n/), ['install --frozen-lockfile', 'install --frozen-lockfile']);
  writeFileSync(join(dir, 'pnpm-lock.yaml'), 'changed\n');
  assert.notEqual(check().status, 0, 'changed lockfile must invalidate the successful state');
});

test('a directory at .env stops setup without altering it or installing dependencies', () => {
  const { dir, run, log } = fixture();
  mkdirSync(join(dir, '.env'));
  writeFileSync(join(dir, '.env', 'keep.txt'), 'preserve');
  const result = run('--install');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Existing \.env is not a regular file/);
  assert.equal(readFileSync(join(dir, '.env', 'keep.txt'), 'utf8'), 'preserve');
  assert.equal(existsSync(log), false);
});

test('a dangling .env symlink stops setup without replacing it', { skip: windows }, () => {
  const { dir, run, log } = fixture();
  const target = join(dir, 'missing-config');
  symlinkSync(target, join(dir, '.env'));
  const result = run('--install');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Existing \.env is not a regular file/);
  assert.equal(existsSync(target), false);
  assert.equal(existsSync(log), false);
});

test('an unreadable .env stops setup without altering it or installing dependencies', { skip: windows || process.getuid?.() === 0 }, () => {
  const { dir, run, log } = fixture({ existingEnv: 'KEEP=1\n' });
  const config = join(dir, '.env');
  chmodSync(config, 0o000);
  try {
    const result = run('--install');
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Existing \.env.*cannot be read/);
    assert.equal(existsSync(log), false);
  } finally {
    chmodSync(config, 0o600);
  }
  assert.equal(readFileSync(config, 'utf8'), 'KEEP=1\n');
});

test('failed install leaves pending state and a later successful retry completes it', () => {
  const { dir, run, check, env } = fixture();
  env.B5_FAKE_FAIL = '1';
  assert.notEqual(run('--install').status, 0);
  assert.equal(JSON.parse(readFileSync(join(dir, 'node_modules', '.b5-install-state.json'), 'utf8')).status, 'pending');
  assert.notEqual(check().status, 0);
  env.B5_FAKE_FAIL = '0';
  assert.equal(run('--install').status, 0);
  assert.equal(check().status, 0);
});

test('install lock and changed workspace inputs invalidate the check', () => {
  const { dir, run, check } = fixture();
  assert.equal(run('--install').status, 0);
  const lock = join(dir, 'node_modules', '.b5-install.lock');
  writeFileSync(lock, 'other setup');
  assert.notEqual(check().status, 0);
  assert.notEqual(run('--install').status, 0);
  // This fixture-owned lock is explicitly removed for the independent input-change check.
  // No project or user files are touched.
  unlinkSync(lock);
  writeFileSync(join(dir, 'pnpm-workspace.yaml'), 'packages: [apps/*]\n');
  assert.notEqual(check().status, 0);
});

test('adding a workspace package invalidates an earlier completed install', () => {
  const { dir, run, check } = fixture();
  assert.equal(run('--install').status, 0);
  mkdirSync(join(dir, 'packages', 'new-package'), { recursive: true });
  writeFileSync(join(dir, 'packages', 'new-package', 'package.json'), '{"name":"new-package"}\n');
  assert.notEqual(check().status, 0);
});

test('missing or mismatched direct dependency invalidates an otherwise matching state', () => {
  const { dir, run, check } = fixture();
  assert.equal(run('--install').status, 0);
  const manifestPath = join(dir, 'package.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  manifest.dependencies = { ajv: '8.20.0' };
  writeFileSync(manifestPath, JSON.stringify(manifest));
  const ajv = join(dir, 'node_modules', 'ajv');
  mkdirSync(ajv);
  writeFileSync(join(ajv, 'package.json'), JSON.stringify({ name: 'ajv', version: '8.20.0' }));
  // Fixture-only setup: simulate an earlier complete install with this input revision.
  const statePath = join(dir, 'node_modules', '.b5-install-state.json');
  const state = JSON.parse(readFileSync(statePath, 'utf8'));
  state.fingerprint = fingerprint(dir);
  writeFileSync(statePath, JSON.stringify(state));
  assert.equal(check().status, 0);
  const moved = join(dir, 'node_modules', 'ajv-disconnected');
  renameSync(ajv, moved); // Move only the test-owned dependency fixture.
  const missing = check();
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr, /ajv@8\.20\.0 is missing or unreadable/);
  renameSync(moved, ajv);
  writeFileSync(join(ajv, 'package.json'), JSON.stringify({ name: 'ajv', version: '8.19.0' }));
  assert.match(check().stderr, /mismatched installed manifest/);
  const failed = run('--install');
  assert.notEqual(failed.status, 0);
  assert.equal(JSON.parse(readFileSync(statePath, 'utf8')).status, 'pending');
});

test('workspace package named dist, patch files and pnpm hooks are tracked', () => {
  for (const [directory, filename] of [['packages/dist', 'package.json'], ['patches', 'fixture.patch'], ['scripts', '.pnpmfile.cjs']]) {
    const { dir, run, check } = fixture();
    assert.equal(run('--install').status, 0);
    mkdirSync(join(dir, directory), { recursive: true });
    writeFileSync(join(dir, directory, filename), 'changed');
    assert.notEqual(check().status, 0, `${directory}/${filename} must invalidate the prior state`);
  }
});

test('symlinked lockfile is rejected even when it has identical contents', { skip: windows }, () => {
  const { dir, run, check } = fixture();
  assert.equal(run('--install').status, 0);
  const lock = join(dir, 'pnpm-lock.yaml');
  const target = join(dir, 'lock-copy.yaml');
  copyFileSync(lock, target);
  unlinkSync(lock); // This is an isolated test fixture, not a project lockfile.
  symlinkSync(target, lock);
  assert.notEqual(check().status, 0);
});

test('symlinked install state is rejected without changing its target', { skip: windows }, () => {
  const { dir, run, check, log } = fixture();
  assert.equal(run('--install').status, 0);
  const state = join(dir, 'node_modules', '.b5-install-state.json');
  const outside = join(dir, 'preserve.txt');
  writeFileSync(outside, 'keep');
  unlinkSync(state); // Only the test-owned state file is replaced.
  symlinkSync(outside, state);
  const before = readFileSync(log, 'utf8');
  assert.notEqual(check().status, 0);
  const result = run('--install');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Refusing symlinked install state/);
  assert.equal(readFileSync(outside, 'utf8'), 'keep');
  assert.equal(readFileSync(log, 'utf8'), before);
});

test('Corepack fallback supplies pinned pnpm when direct pnpm is absent', () => {
  const { run, log } = fixture({ launcher: 'corepack' });
  const result = run('--install');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Using pnpm through Corepack/);
  assert.equal(readFileSync(log, 'utf8').trim(), 'pnpm install --frozen-lockfile');
});

test('Corepack fallback uses the pinned pnpm when direct pnpm has the wrong version', () => {
  const { dir, run, log, env } = fixture({ version: '11.25.1' });
  const direct = join(dir, 'bin', windows ? 'pnpm.cmd' : 'pnpm');
  const corepack = join(dir, 'bin', windows ? 'corepack.cmd' : 'corepack');
  writeFileSync(corepack, readFileSync(direct, 'utf8').replaceAll('B5_FAKE_VERSION', 'B5_COREPACK_VERSION'));
  if (!windows) chmodSync(corepack, 0o755);
  env.B5_COREPACK_VERSION = '11.25.0';
  const result = run('--install');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Using pnpm through Corepack/);
  assert.equal(readFileSync(log, 'utf8').trim(), 'pnpm install --frozen-lockfile');
});

test('an available pnpm with the wrong exact version is rejected', () => {
  const { run, log } = fixture({ version: '11.25.1' });
  const result = run('--install');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /pnpm mismatch/);
  assert.equal(existsSync(log), false);
});

test('Node exact pin mismatch prevents installation', () => {
  const { dir, run, log } = fixture();
  writeFileSync(join(dir, '.nvmrc'), '1.0.0\n');
  const result = run('--install');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Node mismatch/);
  assert.equal(existsSync(log), false);
});

test('foreign, old-format, wrong-Node, or unmarked node_modules are never reused or replaced', () => {
  for (const marker of [null, 'different-platform', `${platform()}-${arch()}`, JSON.stringify({ markerVersion: 2, platform: platform(), arch: arch(), node: '0.0.0', modulesAbi: process.versions.modules })]) {
    const { dir, run, log } = fixture({ existingEnv: 'KEEP=1\n' });
    const modules = join(dir, 'node_modules');
    mkdirSync(modules);
    const evidence = join(modules, 'keep.txt');
    writeFileSync(evidence, 'preserve');
    if (marker) writeFileSync(join(modules, '.b5-install-platform'), marker);
    const result = run('--install');
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /no matching setup platform, Node version and ABI marker/);
    assert.equal(readFileSync(evidence, 'utf8'), 'preserve');
    assert.equal(readFileSync(join(dir, '.env'), 'utf8'), 'KEEP=1\n');
    assert.equal(existsSync(log), false);
  }
});

test('dangling node_modules symlink is refused cleanly without creating its target', { skip: windows }, () => {
  const { dir, run, log } = fixture();
  const target = join(dir, 'missing-modules');
  const link = join(dir, 'node_modules');
  symlinkSync(target, link);
  const result = run('--install');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /no matching setup platform, Node version and ABI marker/);
  assert.equal(readlinkSync(link), target);
  assert.equal(existsSync(target), false);
  assert.equal(existsSync(log), false);
});

test('an uninspectable node_modules stops with a safe diagnostic before installation', () => {
  const { dir, env, log } = fixture();
  const injection = join(dir, 'inject-lstat.mjs');
  writeFileSync(injection, `import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { basename } from 'node:path';
const original = fs.lstatSync;
fs.lstatSync = function(path, ...args) {
  if (basename(String(path)) === 'node_modules') { const error = new Error('synthetic private diagnostic'); error.code = 'EACCES'; throw error; }
  return original.call(this, path, ...args);
};
syncBuiltinESMExports();
`);
  const result = spawnSync(process.execPath, ['--import', injection, join(dir, 'scripts/setup.mjs'), '--install'], { cwd: dir, env, encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Cannot inspect node_modules/);
  assert.doesNotMatch(result.stderr, /synthetic private diagnostic|\n\s+at /);
  assert.equal(existsSync(join(dir, 'node_modules')), false);
  assert.equal(existsSync(log), false);
});
