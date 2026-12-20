// Rewrites the generated appendices of the design spec (A: data tables, B: mission outlines) from the game's own files.
// Sections 1 to 22 are written by hand and left alone. Run it after a data or mission change:
//   node tools/reports/write-spec.mjs          rewrites the appendices
//   node tools/reports/write-spec.mjs --check  changes nothing; exits 1 when they are out of date
import {execFileSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const specFile = join(root, 'Babylon5_Free_Captain_Design_Spec.md');
const appendices = [
  {heading: '# Appendix A. Data tables', script: 'write-spec-tables.mjs'},
  {heading: '# Appendix B. Mission outlines', script: 'write-spec-missions.mjs'},
];

const before = readFileSync(specFile, 'utf8');
const spec = before.replace(/\r\n/g, '\n');
const start = spec.indexOf('\n' + appendices[0].heading + '\n');
if (start < 0) throw new Error('The spec has no "' + appendices[0].heading + '" heading.');

const folder = mkdtempSync(join(tmpdir(), 'b5-spec-'));
let generated;
try {
  generated = appendices.map(({heading, script}) => {
    const out = join(folder, script + '.md');
    execFileSync(process.execPath, [join(root, 'tools/reports', script), out], {cwd: root, stdio: ['ignore', 'ignore', 'inherit']});
    const text = readFileSync(out, 'utf8').replace(/\r\n/g, '\n').trim();
    if (!text.startsWith(heading + '\n')) throw new Error(script + ' did not write "' + heading + '".');
    return text;
  });
} finally {
  rmSync(folder, {recursive: true, force: true});
}

const after = (spec.slice(0, start + 1) + generated.join('\n\n') + '\n').replace(/\n/g, '\r\n');
const changed = after !== before;
if (process.argv.includes('--check')) {
  console.log(changed ? 'The spec appendices are out of date. Run node tools/reports/write-spec.mjs' : 'The spec appendices are up to date.');
  process.exitCode = changed ? 1 : 0;
} else {
  if (changed) writeFileSync(specFile, after);
  console.log(changed ? 'Rewrote the spec appendices.' : 'The spec appendices were already up to date.');
}
