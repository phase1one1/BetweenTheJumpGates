import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, copyFile, readFile, realpath, lstat, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const workspace = fileURLToPath(new URL('../../../', import.meta.url));
const assets = [
  ['meridian/generate-blockout.mjs','meridian_light_freighter.blockout.v003.glb'],
  ['meridian/generate-blockout-v004.mjs','meridian_light_freighter.blockout.v004.glb'],
  ['meridian/generate-blockout-v005.mjs','meridian_light_freighter.blockout.v005.glb'],
  ['meridian/cockpit-interior/generate.mjs','meridian_cockpit_interior.wip.v001.glb'],
  ['light-pulse/generate.mjs','light_pulse_cannon.blockout.v001.glb'],
  ['light-pulse/support/generate.mjs','light_pulse_support.wip.v001.glb'],
  ['drive-mk1/generate.mjs','drive_mk1.blockout.v001.glb'],
  ['reactor-mk1/generate.mjs','fusion_reactor_mk1.blockout.v001.glb'],
  ['cargo-scanner/generate.mjs','cargo_scanner.blockout.v001.glb'],
  ['cargo-scanner/generate-v002.mjs','cargo_scanner.blockout.v002.glb'],
];

test('isolated procedural builds reproduce the existing WIP binaries', async () => {
  const temporary = await mkdtemp(join(tmpdir(), 'meridian-repro-'));
  const identity=await lstat(temporary);
  try {
    for (const [source, binary] of assets) {
      const outputs = [];
      for (const run of ['first','second']) {
        const root = join(temporary, run);
        const script = join(root, 'assets','source','human',source);
        await mkdir(dirname(script), {recursive:true});
        await copyFile(join(workspace,'assets','source','human',source), script);
        execFileSync(process.execPath, [script], {cwd:root, stdio:'pipe'});
        outputs.push(await readFile(join(root,'assets','runtime','human',binary)));
      }
      const checkedIn = await readFile(join(workspace,'assets','runtime','human',binary));
      assert.deepEqual(outputs[0], outputs[1], `${source}: isolated runs differ`);
      assert.deepEqual(outputs[0], checkedIn, `${source}: existing binary differs`);
    }
  } finally {
    const resolved=await realpath(temporary);
    const tempRoot=await realpath(tmpdir());
    const current=await lstat(temporary);
    if (current.isSymbolicLink() || !current.isDirectory() || current.dev !== identity.dev || current.ino !== identity.ino ||
        dirname(resolved) !== tempRoot || !basename(resolved).startsWith('meridian-repro-')) {
      throw new Error('Refusing to remove a temporary directory outside the expected location');
    }
    await rm(resolved, {recursive:true, force:true});
  }
});
