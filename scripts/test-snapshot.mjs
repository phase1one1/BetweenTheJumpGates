// The source snapshot of a test run (scripts/test.mjs). Under WSL every read of a repo file crosses to the Windows drive and costs about 5 ms,
// so a test that loads the sim spent over 8 s opening some 850 small files, in every one of several hundred test processes. The runner
// reads the source once into one file, and each test process loads its modules from that file through a module hook.
// A run also sees one version of the code, even when somebody edits a file meanwhile.
// Only `import` is served. A test that opens a file itself (fs) still reads the real one, and anything not in the snapshot loads as usual.
import { registerHooks } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isMainThread } from 'node:worker_threads';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_DIRS = ['packages', 'apps', 'content', 'tools', 'scripts'];
const SKIP_DIRS = new Set(['node_modules', 'dist', 'public', 'archive', 'saves', 'evidence']);
const SOURCE = /\.(mjs|json)$/;
const READERS = 48;

/** Reads the source into `file`. Returns the number of modules in it. */
export async function writeSnapshot(file) {
  const found = [];
  const walk = async (dir) => {
    let rows;
    try { rows = await readdir(join(root, dir), { withFileTypes: true }); } catch { return; }
    await Promise.all(rows.map((row) => {
      const path = dir + '/' + row.name;
      if (row.isDirectory()) return SKIP_DIRS.has(row.name) || row.name.startsWith('.') ? null : walk(path);
      if (row.isFile() && SOURCE.test(row.name)) found.push(path);
      return null;
    }));
  };
  await Promise.all(SOURCE_DIRS.map(walk));
  const modules = {};
  let next = 0;
  await Promise.all(Array.from({ length: READERS }, async () => {
    while (next < found.length) { const path = found[next++]; try { modules[path] = await readFile(join(root, path), 'utf8'); } catch { /* removed meanwhile: loads as usual */ } }
  }));
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(modules));
  return Object.keys(modules).length;
}
export const removeSnapshot = (file) => rmSync(file, { force: true });

// In a test process (loaded with --import): serve the snapshot. A worker thread gets --import too, but a host starts its workers in
// milliseconds and tests time them, so workers load as usual.
const file = process.env.B5_TEST_SNAPSHOT;
if (file && isMainThread) {
  const modules = new Map(Object.entries(JSON.parse(readFileSync(file, 'utf8')))), base = pathToFileURL(root + '/').href;
  const keyOf = (url) => (url.startsWith(base) ? decodeURIComponent(url.slice(base.length)) : '');
  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (/^\.\.?\//.test(specifier) && context.parentURL?.startsWith(base)) {
        const url = new URL(specifier, context.parentURL).href;
        if (modules.has(keyOf(url))) return { url, format: url.endsWith('.json') ? 'json' : 'module', shortCircuit: true, importAttributes: context.importAttributes };
      }
      return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
      const source = modules.get(keyOf(url));
      // A JSON import without `with {type:'json'}` must fail here as it does in the game: the ordinary loader refuses it.
      if (source === undefined || context.format === 'commonjs' || url.endsWith('.json') && context.importAttributes?.type !== 'json') return nextLoad(url, context);
      return { format: url.endsWith('.json') ? 'json' : 'module', source, shortCircuit: true };
    },
  });
}
