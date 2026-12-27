// Prepare a git worktree so it can run tests and `node scripts/play.mjs --temporary --build`.
//
// Usage: node scripts/worktree-setup.mjs <worktree-path>
//
// Why links and not an install: the pnpm workspace has no workspace links inside node_modules
// (packages/* and apps/* import each other by relative path), and pnpm's layout uses relative
// symlinks. So the main checkout's Linux node_modules (247 MB) and the pinned Linux Node
// (.toolchain/node-v<.nvmrc>-linux-x64, 195 MB) can be shared read-only through directory
// junctions (Windows) or symlinks (Linux). Both Windows Node and WSL follow junctions on /mnt/c.
// Setup takes about a second. Nothing in the main checkout is modified.
//
// Build output (apps/client/dist, .play-build-*) is created inside the worktree, never the main checkout.
// Do not run pnpm install in a worktree: it would write through the link into the main checkout.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmdirSync, symlinkSync, unlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Before removing a worktree run: node scripts/worktree-setup.mjs --unlink <worktree-path>
// It removes only links (never their contents): the two of its own, and those that copies of the game under .tmp have, so `git worktree remove` cannot delete the shared files.
// The main checkout is the parent of the shared git directory, so this works when run from a worktree's own copy too.
const scriptRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const main = dirname(resolve(scriptRoot, execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd: scriptRoot, encoding: 'utf8' }).trim()));
const unlink = process.argv[2] === '--unlink';
const target = process.argv[unlink ? 3 : 2] ? resolve(process.argv[unlink ? 3 : 2]) : '';
if (!target) { console.error('Usage: node scripts/worktree-setup.mjs [--unlink] <worktree-path>'); process.exit(2); }
if (unlink) {
  if (target === main) { console.error('Refusing to unlink the main checkout.'); process.exit(2); }
  for (const link of [join(target, 'node_modules'), ...(existsSync(join(target, '.toolchain')) ? readdirSync(join(target, '.toolchain')) : []).map((n) => join(target, '.toolchain', n))]) {
    try { if (lstatSync(link).isSymbolicLink()) { rmdirSync(link); console.log(`unlinked: ${link}`); } } catch { /* absent */ }
  }
  // Mission films build from a frozen copy in .tmp that links to the same shared folders (2026-12-26: a removal followed one and emptied the shared Node).
  const walk = (folder) => {
    let rows; try { rows = readdirSync(folder, { withFileTypes: true }); } catch { return; }
    for (const row of rows) {
      const path = join(folder, row.name);
      if (row.isSymbolicLink()) { try { rmdirSync(path); } catch { unlinkSync(path); } console.log(`unlinked: ${path}`); }
      else if (row.isDirectory()) walk(path);
    }
  };
  walk(join(target, '.tmp'));
  process.exit(0);
}
if (!existsSync(join(target, '.git'))) { console.error(`${target} is not a git worktree (no .git).`); process.exit(2); }

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
const common = (cwd) => resolve(cwd, git(cwd, 'rev-parse', '--git-common-dir'));
if (resolve(target) === main || common(target).toLowerCase() !== common(main).toLowerCase()) {
  console.error('The path must be a worktree of this repository, and not the main checkout itself.');
  process.exit(2);
}

const pin = readFileSync(join(main, '.nvmrc'), 'utf8').trim();
const link = (from, to) => {
  if (!existsSync(from)) { console.error(`Missing in main checkout: ${from}`); process.exitCode = 1; return; }
  try { lstatSync(to); console.log(`ok (already there): ${to}`); return; } catch { /* create it */ }
  mkdirSync(dirname(to), { recursive: true });
  symlinkSync(from, to, 'junction'); // the type is ignored on Linux
  console.log(`linked: ${to} -> ${from}`);
};

link(join(main, 'node_modules'), join(target, 'node_modules'));
const runtime = `node-v${pin}-linux-x64`;
link(join(main, '.toolchain', runtime), join(target, '.toolchain', runtime));
// Local-only defaults for named saves; temporary hosts do not need it. It is gitignored.
if (existsSync(join(main, '.env')) && !existsSync(join(target, '.env'))) copyFileSync(join(main, '.env'), join(target, '.env'));

const status = git(target, 'status', '--porcelain');
console.log(status ? `Warning: worktree status is not clean:\n${status}` : 'Worktree is ready and git status is clean.');
console.log('Next: node --test packages/sim/<file>.test.mjs ; node scripts/play.mjs --lan --port <your range> --temporary --build');
