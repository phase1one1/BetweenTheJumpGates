import { spawnSync } from 'node:child_process';
import { accessSync, closeSync, constants, copyFileSync, existsSync, lstatSync, mkdirSync, openSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { atomicStateWrite, environment, fingerprint, verifyDirectDependencies } from './install-state.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
if (args.some((arg) => arg !== '--install') || args.filter((arg) => arg === '--install').length > 1) {
  console.error('Usage: node scripts/setup.mjs [--install]');
  process.exit(2);
}
const install = args.includes('--install');
const windows = process.platform === 'win32';
let pnpmLauncher = 'pnpm';
const runPnpm = (args) => {
  // All arguments are fixed literals below, never user-supplied shell text.
  const pnpmArgs = pnpmLauncher === 'corepack' ? ['pnpm', ...args] : args;
  const command = windows ? process.env.ComSpec || 'cmd.exe' : pnpmLauncher;
  const commandArgs = windows ? ['/d', '/s', '/c', `${pnpmLauncher}.cmd ${pnpmArgs.join(' ')}`] : pnpmArgs;
  return spawnSync(command, commandArgs, { cwd: root, encoding: 'utf8', windowsHide: true, timeout: 180000 });
};

try {
  copyFileSync(join(root, '.env.example'), join(root, '.env'), constants.COPYFILE_EXCL);
  console.log('Created .env from .env.example. Review local defaults before use.');
} catch (error) {
  if (error.code === 'EEXIST') {
    try {
      if (!statSync(join(root, '.env')).isFile()) throw new Error('not a regular file');
      accessSync(join(root, '.env'), constants.R_OK);
      console.log('Existing .env preserved.');
    } catch {
      console.error('Existing .env is not a regular file or cannot be read; it was preserved and setup stopped.');
      process.exit(1);
    }
  }
  else { console.error(`Could not prepare .env: ${error.message}`); process.exit(1); }
}

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const nodePin = readFileSync(join(root, '.nvmrc'), 'utf8').trim().replace(/^v/, '');
const pnpmPin = /^pnpm@(\d+\.\d+\.\d+)$/.exec(pkg.packageManager || '')?.[1];
let ready = true;
// This project uses a bounded LTS major range. Refuse unknown range syntax
// rather than silently accepting a pin that conflicts with package.json.
const engine = /^>=(\d+)\.(\d+)\.(\d+)\s+<(\d+)(?:\.0\.0)?$/.exec(pkg.engines?.node || '');
const version = /^(\d+)\.(\d+)\.(\d+)$/.exec(nodePin);
if (!engine || !version) {
  console.error('Unsupported or missing Node engines range or exact .nvmrc version.');
  ready = false;
} else {
  const pin = version.slice(1).map(Number);
  const minimum = engine.slice(1, 4).map(Number);
  const meetsMinimum = pin[0] > minimum[0] || (pin[0] === minimum[0] &&
    (pin[1] > minimum[1] || (pin[1] === minimum[1] && pin[2] >= minimum[2])));
  if (!meetsMinimum || pin[0] >= Number(engine[4])) {
    console.error('The .nvmrc pin conflicts with the Node engines range in package.json.');
    ready = false;
  }
}
if (process.version !== `v${nodePin}`) {
  console.error(`Node mismatch: expected ${nodePin}, found ${process.version}. Use the pinned Node in this environment.`);
  ready = false;
} else console.log(`Node ${process.version} matches .nvmrc.`);
if (!pnpmPin) { console.error('Missing exact pnpm packageManager pin.'); ready = false; }
let pnpmVersion = runPnpm(['--version']);
if (pnpmVersion.status !== 0 || (pnpmPin && pnpmVersion.stdout?.trim() !== pnpmPin)) {
  const directVersion = pnpmVersion;
  pnpmLauncher = 'corepack';
  const corepackVersion = runPnpm(['--version']);
  if (corepackVersion.status === 0 && corepackVersion.stdout?.trim() === pnpmPin) {
    pnpmVersion = corepackVersion;
    console.log('Using pnpm through Corepack.');
  } else {
    pnpmLauncher = 'pnpm';
    pnpmVersion = directVersion.status === 0 ? directVersion : corepackVersion;
  }
}
const observedPnpm = pnpmVersion.stdout?.trim() || '';
if (pnpmVersion.status !== 0 || observedPnpm !== pnpmPin) {
  console.error(`pnpm mismatch or unavailable: expected ${pnpmPin || 'an exact pin'}, found ${observedPnpm || 'none on PATH'}.`);
  console.error('Make the pinned pnpm or Corepack available in this environment; no global pnpm package is installed by this script.');
  ready = false;
} else console.log(`pnpm ${pnpmPin} matches packageManager.`);
if (!existsSync(join(root, 'pnpm-lock.yaml'))) { console.error('pnpm-lock.yaml is missing.'); ready = false; }

if (!ready) {
  console.error('Setup checks failed; dependency installation was not attempted.');
  process.exit(1);
}
if (!install) {
  console.log('Pin checks passed. Run with --install to install the frozen lockfile in this environment.');
  console.log('Docker, database, migrations and game services were not started or modified.');
  process.exit(0);
}

const modules = join(root, 'node_modules');
const marker = join(modules, '.b5-install-platform');
const current = environment();
let modulesEntry;
try { modulesEntry = lstatSync(modules); }
catch (error) {
  if (error.code !== 'ENOENT') {
    console.error('Cannot inspect node_modules; existing files were preserved and installation was not attempted.');
    process.exit(1);
  }
}
if (modulesEntry) {
  let recorded;
  try { if (!modulesEntry.isSymbolicLink() && !lstatSync(marker).isSymbolicLink()) recorded = JSON.parse(readFileSync(marker, 'utf8')); } catch { /* Unknown and legacy markers are not adopted. */ }
  if (!recorded || Object.keys(current).some((key) => recorded[key] !== current[key])) {
    console.error('Existing node_modules has no matching setup platform, Node version and ABI marker. Use a separate checkout/install for each environment; this script will not replace it.');
    process.exit(1);
  }
} else {
  mkdirSync(modules);
  writeFileSync(marker, `${JSON.stringify(current)}\n`, { flag: 'wx' });
}
const lockPath = join(modules, '.b5-install.lock');
let lock;
try { lock = openSync(lockPath, 'wx', 0o600); }
catch { console.error('Another setup is running or an existing install lock requires review; no installation attempted.'); process.exit(1); }
try {
  closeSync(lock);
  const inputHash = fingerprint(root);
  const statePath = join(modules, '.b5-install-state.json');
  const state = { stateVersion: 1, status: 'pending', environment: current, fingerprint: inputHash };
  atomicStateWrite(statePath, state);
  console.log('Installing from the frozen lockfile; no global packages or services will be changed.');
  const result = runPnpm(['install', '--frozen-lockfile']);
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error) console.error(result.error.message);
  if (result.status !== 0) throw new Error('Dependency install failed; existing files were retained.');
  if (fingerprint(root) !== inputHash) throw new Error('Dependency inputs changed during installation; success was not recorded.');
  verifyDirectDependencies(root);
  atomicStateWrite(statePath, { ...state, status: 'complete' });
  console.log('Dependency installation completed. Database and game services remain separate.');
} catch (error) {
  console.error(`Setup failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  unlinkSync(lockPath);
}
