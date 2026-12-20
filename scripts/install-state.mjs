// Detects changed install inputs; this is not an audit of installed package contents.
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { arch, platform } from 'node:os';
import { join, relative, sep } from 'node:path';

// Do not omit directories such as packages/dist: they can be workspace packages.
const excluded = new Set(['node_modules', '.git', '.toolchain']);
export const environment = () => ({ markerVersion: 2, platform: platform(), arch: arch(), node: process.versions.node, modulesAbi: process.versions.modules });

function inputPaths(root) {
  const paths = ['.nvmrc', 'pnpm-lock.yaml', 'pnpm-workspace.yaml'];
  function visit(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) {
        if (!excluded.has(entry.name)) throw new Error('Symlinked project inputs cannot be verified.');
        continue;
      }
      const absolute = join(dir, entry.name);
      if (entry.isDirectory() && !excluded.has(entry.name)) visit(absolute);
      else if (entry.isFile() && entry.name === 'package.json') paths.push(relative(root, absolute));
      else if (entry.isFile() && ['.pnpmfile.cjs', 'pnpmfile.cjs', '.pnpmfile.mjs', 'pnpmfile.mjs'].includes(entry.name)) paths.push(relative(root, absolute));
      else if (entry.isFile() && relative(root, absolute).split(sep)[0] === 'patches') paths.push(relative(root, absolute));
    }
  }
  visit(root);
  return [...new Set(paths)].sort();
}

export function fingerprint(root) {
  const hash = createHash('sha256');
  for (const path of inputPaths(root)) {
    const absolute = join(root, path);
    const info = lstatSync(absolute);
    if (info.isSymbolicLink() || !info.isFile()) throw new Error(`Install input is not a regular file: ${path}`);
    const contents = readFileSync(absolute);
    const name = path.split(sep).join('/');
    hash.update(`${Buffer.byteLength(name)}:${name}:${contents.length}:`);
    hash.update(contents);
  }
  return hash.digest('hex');
}

// Require the exact declared direct dependencies to be present for each discovered
// project manifest. This checks manifests, not package content or transitive integrity.
export function verifyDirectDependencies(root) {
  for (const path of inputPaths(root).filter((item) => item === 'package.json' || item.endsWith(`${sep}package.json`))) {
    const manifestPath = join(root, path);
    const project = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const declared = new Map();
    for (const group of ['dependencies', 'devDependencies', 'optionalDependencies']) {
      const values = project[group] || {};
      if (typeof values !== 'object' || Array.isArray(values)) throw new Error(`Invalid ${group} in ${path}.`);
      for (const [name, version] of Object.entries(values)) {
        if (!/^(?:@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*$/.test(name) ||
            typeof version !== 'string' || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(version)) {
          throw new Error(`Unsupported non-exact direct dependency ${name} in ${path}.`);
        }
        if (declared.has(name) && declared.get(name) !== version) throw new Error(`Conflicting direct dependency ${name} in ${path}.`);
        declared.set(name, version);
      }
    }
    for (const [name, expected] of declared) {
      const dependency = join(root, path.slice(0, -'package.json'.length), 'node_modules', ...name.split('/'), 'package.json');
      let installed;
      try { installed = JSON.parse(readFileSync(dependency, 'utf8')); }
      catch { throw new Error(`Direct dependency ${name}@${expected} is missing or unreadable for ${path}.`); }
      if (installed.name !== name || installed.version !== expected) {
        throw new Error(`Direct dependency ${name}@${expected} has a mismatched installed manifest for ${path}.`);
      }
    }
  }
}

export function atomicStateWrite(path, state) {
  let existingStat;
  try { existingStat = lstatSync(path); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (existingStat) {
    if (existingStat.isSymbolicLink()) throw new Error('Refusing symlinked install state.');
    let existing;
    try { existing = JSON.parse(readFileSync(path, 'utf8')); } catch { throw new Error('Unrecognized existing install state; not modified.'); }
    if (existing.stateVersion !== 1 || !['pending', 'complete'].includes(existing.status)) throw new Error('Unrecognized existing install state; not modified.');
  }
  const temp = `${path}.${randomBytes(8).toString('hex')}.tmp`;
  writeFileSync(temp, `${JSON.stringify(state)}\n`, { flag: 'wx', mode: 0o600 });
  renameSync(temp, path);
}

export function checkInstall(root) {
  const modules = join(root, 'node_modules');
  if (!existsSync(modules) || lstatSync(modules).isSymbolicLink()) throw new Error('No valid local node_modules directory.');
  function ensureUnlocked() {
    try {
      lstatSync(join(modules, '.b5-install.lock'));
      throw new Error('Dependency installation is in progress or an install lock needs review.');
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  ensureUnlocked();
  const markerPath = join(modules, '.b5-install-platform');
  if (!existsSync(markerPath) || lstatSync(markerPath).isSymbolicLink()) throw new Error('No valid setup platform marker.');
  let marker;
  try { marker = JSON.parse(readFileSync(markerPath, 'utf8')); } catch { throw new Error('Setup platform marker is invalid.'); }
  const current = environment();
  if (!marker || Object.keys(current).some((key) => marker[key] !== current[key])) throw new Error('Setup platform marker belongs to a different environment.');
  const statePath = join(modules, '.b5-install-state.json');
  if (!existsSync(statePath) || lstatSync(statePath).isSymbolicLink()) throw new Error('No valid successful install state; run setup in a fresh workspace.');
  let state;
  let serialized;
  try { serialized = readFileSync(statePath, 'utf8'); state = JSON.parse(serialized); } catch { throw new Error('Install state is invalid.'); }
  if (state.stateVersion !== 1 || state.status !== 'complete' || !state.environment || Object.keys(current).some((key) => state.environment[key] !== current[key])) {
    throw new Error('Install state is incomplete or belongs to a different environment.');
  }
  if (state.fingerprint !== fingerprint(root)) throw new Error('Dependency inputs changed since the successful frozen install.');
  verifyDirectDependencies(root);
  // Detect an install that began during the input scan. This is a point-in-time
  // check; callers must still avoid starting commands concurrently with setup.
  ensureUnlocked();
  if (lstatSync(statePath).isSymbolicLink() || readFileSync(statePath, 'utf8') !== serialized) throw new Error('Install state changed during verification.');
  return state;
}
