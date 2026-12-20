import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {validateBlockout} from '../source/human/meridian/validate-blockout.mjs';

const root = new URL('../../',import.meta.url);
const manifest = JSON.parse(await readFile(new URL('./meridian-wip-v003.draft.json',import.meta.url),'utf8'));
// This fixture test deliberately opens fixed project paths; it does not follow
// paths supplied by untrusted manifests or implement path authorization.
const sourcePath='assets/source/human/meridian/generate-blockout.mjs';
const runtimePath='assets/runtime/human/meridian_light_freighter.blockout.v003.glb';
const readProject = path => readFile(new URL(path,root));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

function verifyManifest(candidate,source,glb) {
  assert.equal(candidate.source.path,sourcePath);
  assert.equal(candidate.runtime.path,runtimePath);
  assert.equal(sha(source),candidate.source.sha256);
  assert.equal(sha(glb),candidate.runtime.sha256);
  assert.equal(validateBlockout(glb).triangles,120);
  assert.deepEqual(candidate.coordinates,{units:'meters',handedness:'right',up:'+Y',forward:'-Z',rootAdapter:'identity'});
  assert.deepEqual(candidate.root,{node:'meridian_root',translationM:[0,0,0],rotationXyzw:[0,0,0,1],scale:[1,1,1]});
  const size=glb.readUInt32LE(12);
  const doc=JSON.parse(glb.toString('utf8',20,20+size));
  const rootNode=doc.nodes[doc.scenes[doc.scene].nodes[0]];
  assert.equal(rootNode.name,candidate.root.node);
  for (const key of ['translation','rotation','scale','matrix']) assert.equal(rootNode[key],undefined);
  const children=rootNode.children.map(i=>doc.nodes[i]);
  assert.deepEqual(candidate.sockets.map(s=>s.node).sort(),['mount_nose_a','mount_rack_a','cockpit_view','engine_01','engine_02'].sort());
  for (const socket of candidate.sockets) {
    const found=children.filter(node=>node.name===socket.node);
    assert.equal(found.length,1);
    assert.deepEqual(found[0].translation,socket.translationM);
    assert.deepEqual(socket.rotationXyzw,[0,0,0,1]);
    assert.deepEqual(socket.scale,[1,1,1]);
    assert.equal(found[0].rotation,undefined); assert.equal(found[0].scale,undefined); assert.equal(found[0].matrix,undefined);
  }
  assert.equal(candidate.status,'draft_not_approved_not_runtime');
  assert.equal(candidate.collision.status,'unimplemented_not_for_runtime');
  assert.equal(candidate.collision.proxyAssetPath,null);
  assert.equal(candidate.lods.status,'unimplemented');
  assert.deepEqual(candidate.lods.renderLevels,[]);
  assert.deepEqual(candidate.review,{productionArtAccepted:false,runtimeManifestAccepted:false,collisionAccepted:false,lodAccepted:false});
  const box=candidate.collision.proposedBroadPhaseOnly;
  assert.equal(box.kind,'box');
  assert.deepEqual(box.centerM,[0,0.2,-1]);
  assert.deepEqual(box.halfExtentsM,[6,2.2,15]);
}

const source=await readProject(sourcePath), glb=await readProject(runtimePath);
test('fixture manifest hashes, root, sockets and draft declarations match actual files',()=>{
  assert.doesNotThrow(()=>verifyManifest(manifest,source,glb));
});
test('rejects omitted/altered sockets, root, axes and bogus acceptance',()=>{
  const variants=[];
  const missing=structuredClone(manifest); missing.sockets.pop(); variants.push(missing);
  const moved=structuredClone(manifest); moved.sockets[0].translationM[0]=1; variants.push(moved);
  const rotated=structuredClone(manifest); rotated.root.rotationXyzw=[0,1,0,0]; variants.push(rotated);
  const axes=structuredClone(manifest); axes.coordinates.forward='+Z'; variants.push(axes);
  const emptyReview=structuredClone(manifest); emptyReview.review={}; variants.push(emptyReview);
  const accepted=structuredClone(manifest); accepted.collision.status='approved'; variants.push(accepted);
  const badHash=structuredClone(manifest); badHash.runtime.sha256='0'.repeat(64); variants.push(badHash);
  const escape=structuredClone(manifest); escape.runtime.path='../outside.glb'; variants.push(escape);
  for (const candidate of variants) assert.throws(()=>verifyManifest(candidate,source,glb));
});
