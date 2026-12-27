// What a passed test file depended on, so that a later run can tell whether its result still stands (scripts/test.mjs, "resume").
// Loaded with --import into each test process, this file notes every module the test loads, every repo file it opens, every folder it lists and
// every path it asks about. A test that starts another program or a worker thread hides what those read: its result stands only for exactly
// the same checkout (`whole`). The runner writes the notes beside the result; nothing here ever skips a test.
import childProcess from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { registerHooks, syncBuiltinESMExports } from 'node:module';
import { relative, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import threads from 'node:worker_threads';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const hashOf = (text) => createHash('sha1').update(text).digest('base64url');

/** What stands at `path` now, as seen by one kind of use: 'i' loaded, 'r' opened, 'd' listed, 'e' asked about. */
export function stateOf(kind, path, sources) {
  if (kind !== 'd' && kind !== 'e' && sources && path in sources) return hashOf(sources[path]);
  const abs = resolve(root, path);
  try {
    if (kind === 'e') return fs.existsSync(abs) ? 'there' : 'missing';
    return hashOf(kind === 'd' ? fs.readdirSync(abs).sort().join('\n') : fs.readFileSync(abs, 'utf8'));
  } catch (error) { return error.code ?? 'unreadable'; }
}

const out = process.env.B5_TEST_DEPS;
// Only the process that runs the test, not the `node --test` around it.
if (out && process.env.NODE_TEST_CONTEXT && threads.isMainThread) {
  const seen = new Set(), write = fs.writeFileSync;
  let whole = false;
  const note = (kind, target) => {
    if (typeof target === 'number' || target == null) return;
    let path;
    try { path = relative(root, resolve(target instanceof URL ? fileURLToPath(target) : String(target))).replaceAll('\\', '/') || '.'; } catch { return; }
    if (path.startsWith('..') || /(^|\/)node_modules(\/|$)|^\.(git|toolchain)(\/|$)/.test(path)) return;// packages: the lockfile is part of the key
    if (kind !== 'i' && /^\.tmp(\/|$)/.test(path)) return;// scratch the tests write themselves
    seen.add(kind + path);
  };
  registerHooks({ load(url, context, nextLoad) { if (url.startsWith('file:')) note('i', new URL(url.split(/[?#]/)[0])); return nextLoad(url, context); } });
  const wrap = (object, name, before) => {
    const original = object[name];
    if (typeof original !== 'function') return;
    const wrapped = function (...args) { before(...args); return original.apply(this, args); };
    for (const key of Reflect.ownKeys(original)) if (!['length', 'name', 'prototype'].includes(key)) Object.defineProperty(wrapped, key, Object.getOwnPropertyDescriptor(original, key));
    object[name] = wrapped;
  };
  for (const name of ['readFileSync', 'readFile', 'openSync', 'open', 'createReadStream', 'copyFileSync', 'cpSync']) wrap(fs, name, (path) => note('r', path));
  for (const name of ['readFile', 'open', 'copyFile', 'cp']) wrap(fs.promises, name, (path) => note('r', path));
  const list = (path, options) => { note('d', path); if (options?.recursive) whole = true; };
  for (const name of ['readdirSync', 'readdir', 'opendirSync', 'opendir']) wrap(fs, name, list);
  for (const name of ['readdir', 'opendir']) wrap(fs.promises, name, list);
  for (const name of ['existsSync', 'statSync', 'lstatSync', 'accessSync', 'stat', 'access']) wrap(fs, name, (path) => note('e', path));
  for (const name of ['stat', 'lstat', 'access']) wrap(fs.promises, name, (path) => note('e', path));
  for (const name of ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork']) wrap(childProcess, name, () => { whole = true; });
  const Worker = threads.Worker;
  threads.Worker = class extends Worker { constructor(...args) { whole = true; super(...args); } };
  syncBuiltinESMExports();
  process.on('exit', () => { try { write(out, JSON.stringify({ whole, uses: [...seen].sort() })); } catch { /* no notes: the file simply runs again next time */ } });
}
