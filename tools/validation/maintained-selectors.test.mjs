// Fast guard: every element id the maintained browser checks query must still exist in apps/client.
// Maintained scripts are listed in tools/validation/MAINTAINED.md (backticked *.mjs names in the table).
// Not a browser run: it only checks that each '#id' / getElementById('id') / id="..." literal appears as a word
// in apps/client source, so a UI rename that strands a check fails here instead of in a 10-minute Edge run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const clientDir = join(here, '..', '..', 'apps', 'client');

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist' || name.startsWith('.')) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (/\.(html|js|mjs|css)$/.test(name)) out.push(p);
  }
  return out;
}

const clientWords = new Set();
for (const file of walk(clientDir)) {
  if (/\.test\.mjs$/.test(file)) continue;
  for (const m of readFileSync(file, 'utf8').matchAll(/[A-Za-z][\w-]*/g)) clientWords.add(m[0]);
}

const manifest = readFileSync(join(here, 'MAINTAINED.md'), 'utf8');
const maintained = [...new Set([...manifest.matchAll(/^\|\s*`([\w.\-]+\.(?:mjs|js))`/gm)].map(m => m[1]))];

// Ids that are deliberately absent from apps/client (add with a reason), keyed by script.
const ignoredByScript = {
  'ship-display-edge.mjs': new Set(['cameraLabel']), // asserts the removed cockpit toggle stays gone
};

// Ids the client builds as prefix + suffix (inspector.id='eq-inspector-'+source): accept any id starting with such a prefix.
const clientPrefixes = new Set();
for (const file of walk(clientDir)) {
  if (/\.test\.mjs$/.test(file)) continue;
  const text = readFileSync(file, 'utf8');
  for (const m of text.matchAll(/id\s*=\s*['"`]([A-Za-z][\w-]*-)['"`]\s*\+/g)) clientPrefixes.add(m[1]);
  for (const m of text.matchAll(/id\s*=\s*['"`]([A-Za-z][\w-]*-)\$\{/g)) clientPrefixes.add(m[1]);
  for (const m of text.matchAll(/\bid=["']([A-Za-z][\w-]*-)\$\{/g)) clientPrefixes.add(m[1]);
}
const existsInClient = (id) => clientWords.has(id) || [...clientPrefixes].some(p => id.startsWith(p));

function selectorIds(source) {
  const ids = new Set();
  const add = (raw) => {
    const id = raw.replace(/[-_]+$/, '');
    if (!id || /^[0-9a-f]{3,8}$/i.test(id)) return;
    ids.add(id);
  };
  for (const m of source.matchAll(/getElementById\(\s*['"`]([A-Za-z][\w-]*)/g)) add(m[1]);
  for (const m of source.matchAll(/querySelector(?:All)?\(\s*['"`][^'"`]*?#([A-Za-z][\w-]*)/g)) add(m[1]);
  for (const m of source.matchAll(/(?:waitForSelector|click|type|exists|text|visible|has)\(\s*['"`]#([A-Za-z][\w-]*)/g)) add(m[1]);
  for (const m of source.matchAll(/['"`]#([A-Za-z][\w-]*)/g)) add(m[1]);
  return [...ids];
}

test('maintained manifest lists scripts that exist', () => {
  assert.ok(maintained.length > 40, `manifest parsed ${maintained.length} scripts`);
  for (const name of maintained) assert.ok(statSync(join(here, name)).isFile(), `${name} listed in MAINTAINED.md`);
});

for (const name of maintained) {
  test(`${name}: selectors exist in apps/client`, () => {
    const source = readFileSync(join(here, name), 'utf8');
    // Elements the script itself creates (o.id='contactSheet', id="x" in injected markup) are not client ids.
    const own = new Set([...source.matchAll(/\bid\s*=\s*\\?['"]([A-Za-z][\w-]*)/g)].map(m => m[1]));
    const ignored = ignoredByScript[name] ?? new Set();
    const missing = selectorIds(source).filter(id => !existsInClient(id) && !own.has(id) && !ignored.has(id));
    assert.deepEqual(missing, [], `${name} queries ids that no longer exist in apps/client: ${missing.join(', ')}`);
  });
}
