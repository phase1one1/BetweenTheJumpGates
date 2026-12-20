import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const root = new URL('../../', import.meta.url);
const ledger = JSON.parse(await readFile(new URL('./g1-wip-source-bindings.draft.json',import.meta.url)));
const expected = [
  ['hull_v005','assets/source/human/meridian/generate-blockout-v005.mjs','assets/runtime/human/meridian_light_freighter.blockout.v005.glb'],
  ['drive_v001','assets/source/human/drive-mk1/generate.mjs','assets/runtime/human/drive_mk1.blockout.v001.glb'],
  ['reactor_v001','assets/source/human/reactor-mk1/generate.mjs','assets/runtime/human/fusion_reactor_mk1.blockout.v001.glb'],
  ['cannon_v001','assets/source/human/light-pulse/generate.mjs','assets/runtime/human/light_pulse_cannon.blockout.v001.glb'],
  ['scanner_v002','assets/source/human/cargo-scanner/generate-v002.mjs','assets/runtime/human/cargo_scanner.blockout.v002.glb'],
];
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
test('review ledger binds exact WIP generator and runtime bytes',async()=>{
  assert.equal(ledger.status,'review_only_not_registered_not_rights_approval');
  assert.deepEqual(ledger.entries.map(e=>[e.candidate,e.source,e.runtime]),expected); // Fixed paths, not an untrusted path resolver.
  for(const item of ledger.entries) for(const [path,digest] of [[item.source,item.sourceSha256],[item.runtime,item.runtimeSha256]]) {
    assert.match(digest,/^[0-9a-f]{64}$/);
    const bytes=await readFile(new URL(path,root));
    assert.equal(sha(bytes),digest,path);
    const altered=Buffer.from(bytes);altered[0]^=1;assert.notEqual(sha(altered),digest);
  }
});
