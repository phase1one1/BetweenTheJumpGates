import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

// Fixed review fixture, not a generic manifest/path resolver or asset approval.
const root=new URL('../../',import.meta.url);
const readJson=async p=>JSON.parse(await readFile(new URL(p,root)));
const records=await readJson('content/fixtures/g1-candidates/records.draft.json');
const manifest=await readJson('assets/manifests/meridian-wip-v003.draft.json');
const candidate=records.records.find(r=>r.id==='asset.ship.human.meridian');
const sourcePath='assets/source/human/meridian/generate-blockout.mjs';
const runtimePath='assets/runtime/human/meridian_light_freighter.blockout.v003.glb';
const sha=b=>createHash('sha256').update(b).digest('hex');
function matchesMetadata(c,m){
  assert.equal(c.id,m.candidateAssetId);assert.equal(c.kind,'visual_asset');assert.equal(c.status,'wip_not_accepted');
  assert.equal(c.provenanceRecord,'assets/manifests/meridian-wip-v003.draft.json');
  assert.equal(c.candidateRuntimePath,runtimePath);assert.equal(m.runtime.path,runtimePath);
  assert.equal(m.revision,'blockout.v003');assert.equal(m.source.path,sourcePath);
  assert.equal(m.status,'draft_not_approved_not_runtime');
}
function matchesBytes(m,sourceBytes,binaryBytes){
  assert.equal(m.source.sha256,sha(sourceBytes));assert.equal(m.runtime.sha256,sha(binaryBytes));
}
test('actual G1 draft hull path agrees with its v003 review manifest and bytes',async()=>{
  matchesMetadata(candidate,manifest);
  const source=await readFile(new URL(sourcePath,root)),binary=await readFile(new URL(runtimePath,root));
  matchesBytes(manifest,source,binary);
});
test('rejects a v006 path swapped under the v003 provenance record and stale bytes',async()=>{
  matchesMetadata(candidate,manifest);
  const changed=structuredClone(candidate);changed.candidateRuntimePath='assets/runtime/human/meridian_light_freighter.blockout.v006.glb';
  assert.throws(()=>matchesMetadata(changed,manifest));
  const coordinated=structuredClone(manifest),changedBoth=structuredClone(candidate);
  coordinated.runtime.path=changedBoth.candidateRuntimePath='assets/runtime/human/meridian_light_freighter.blockout.v005.glb';
  coordinated.revision='blockout.v005';assert.throws(()=>matchesMetadata(changedBoth,coordinated));
  const wrongRevision=structuredClone(manifest);wrongRevision.revision='blockout.v005';
  assert.throws(()=>matchesMetadata(candidate,wrongRevision));
  const source=await readFile(new URL(sourcePath,root)),binary=await readFile(new URL(runtimePath,root));
  const stale=Buffer.from(binary);stale[stale.length-1]^=1;assert.throws(()=>matchesBytes(manifest,source,stale));
  const wrong=structuredClone(manifest);wrong.candidateAssetId='asset.ship.human.other';assert.throws(()=>matchesMetadata(candidate,wrong));
});
