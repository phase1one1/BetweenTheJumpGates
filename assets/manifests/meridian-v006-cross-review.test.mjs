import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {readIdentityMeshBounds} from '../source/human/meridian/cockpit-frustum-review.mjs';

const root=new URL('../../',import.meta.url);
const m=JSON.parse(await readFile(new URL('./meridian-wip-v006.draft.json',import.meta.url)));
const envelope=JSON.parse(await readFile(new URL('../source/human/meridian/broadphase-v006.draft.json',import.meta.url)));
const bytes=await readFile(new URL('assets/runtime/human/meridian_light_freighter.blockout.v006.glb',root));
const doc=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12))),boxes=readIdentityMeshBounds(bytes);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5);

test('manifest, visual envelope and actual outlet geometry remain explicitly review-only and byte-consistent',()=>{
  const hash=createHash('sha256').update(bytes).digest('hex');
  assert.equal(m.runtime.sha256,hash);assert.equal(envelope.assetSha256,hash);assert.equal(m.runtime.path,envelope.asset);
  assert.equal(m.status,'draft_not_approved_not_runtime');assert.equal(envelope.status,'review_only_not_runtime_not_accepted');
  assert.equal(m.collision.status,'unimplemented_not_for_runtime');assert.equal(m.collision.proxyAssetPath,null);
  for(const [name,plate,x] of [['engine_01','outlet_port',-3.2],['engine_02','outlet_starboard',3.2]]){
    const socket=m.sockets.find(s=>s.node===name),node=doc.nodes.find(n=>n.name===name),box=boxes.find(b=>b.name===plate);
    assert.ok(socket && node && box);assert.deepEqual(socket.translationM,[x,0,14]);assert.deepEqual(node.translation,socket.translationM);
    near(box.min[2],socket.translationM[2]);near(box.max[2]-socket.translationM[2],0.12);
    assert.ok(socket.translationM[0]>=box.min[0] && socket.translationM[0]<=box.max[0]);
  }
  const visualMax=Math.max(...boxes.map(b=>b.max[2]));near(visualMax,14.12);
  assert.ok(envelope.centerM[2]+envelope.halfExtentsM[2]>visualMax);
});
