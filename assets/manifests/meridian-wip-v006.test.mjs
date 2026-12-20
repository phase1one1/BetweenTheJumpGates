import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {readIdentityMeshBounds} from '../source/human/meridian/cockpit-frustum-review.mjs';

const root=new URL('../../',import.meta.url), manifest=JSON.parse(await readFile(new URL('./meridian-wip-v006.draft.json',import.meta.url)));
const sourcePath='assets/source/human/meridian/generate-blockout-v006.mjs',binaryPath='assets/runtime/human/meridian_light_freighter.blockout.v006.glb';
const source=await readFile(new URL(sourcePath,root)),binary=await readFile(new URL(binaryPath,root));
const sha=b=>createHash('sha256').update(b).digest('hex');
function check(m){
  assert.equal(m.status,'draft_not_approved_not_runtime');assert.equal(m.revision,'blockout.v006');assert.equal(m.candidateAssetId,'asset.ship.human.meridian');
  assert.equal(m.source.path,sourcePath);assert.equal(m.runtime.path,binaryPath);assert.equal(m.source.sha256,sha(source));assert.equal(m.runtime.sha256,sha(binary));
  assert.deepEqual(m.coordinates,{units:'meters',handedness:'right',up:'+Y',forward:'-Z',rootAdapter:'identity'});
  assert.deepEqual(m.root,{node:'meridian_root',translationM:[0,0,0],rotationXyzw:[0,0,0,1],scale:[1,1,1]});
  assert.equal(m.provenance.rightsReview,'unreviewed');assert.equal(m.provenance.approvalOwner,null);
  assert.equal(m.collision.status,'unimplemented_not_for_runtime');assert.equal(m.collision.proxyAssetPath,null);assert.equal(m.lods.status,'unimplemented');assert.deepEqual(m.lods.renderLevels,[]);
  assert.deepEqual(m.review,{productionArtAccepted:false,runtimeManifestAccepted:false,collisionAccepted:false,lodAccepted:false});
  assert.equal(readIdentityMeshBounds(binary).length,16);
  const d=JSON.parse(binary.toString('utf8',20,20+binary.readUInt32LE(12))),r=d.nodes[d.scenes[d.scene].nodes[0]];assert.equal(r.name,m.root.node);
  const expected=['mount_nose_a','mount_rack_a','cockpit_view','engine_01','engine_02'];assert.deepEqual(m.sockets.map(s=>s.node),expected);
  for(const s of m.sockets){const matches=r.children.map(i=>d.nodes[i]).filter(n=>n.name===s.node);assert.equal(matches.length,1);assert.deepEqual(matches[0].translation,s.translationM);for(const k of ['rotation','scale','matrix','mesh'])assert.equal(matches[0][k],undefined);}
}
test('v006 source, binary, local sockets and review status match the draft',()=>check(manifest));
test('rejects stale hashes, changed or missing sockets and acceptance claims',()=>{
  let m=structuredClone(manifest);m.runtime.sha256='0'.repeat(64);assert.throws(()=>check(m));
  m=structuredClone(manifest);m.sockets[0].translationM[2]=15;assert.throws(()=>check(m));
  m=structuredClone(manifest);m.sockets.pop();assert.throws(()=>check(m));
  m=structuredClone(manifest);m.review.collisionAccepted=true;assert.throws(()=>check(m));
});
