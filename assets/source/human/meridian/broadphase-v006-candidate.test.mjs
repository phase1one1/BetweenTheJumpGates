import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {readIdentityMeshBounds} from './cockpit-frustum-review.mjs';

const bytes=await readFile(new URL('../../../runtime/human/meridian_light_freighter.blockout.v006.glb',import.meta.url));
const candidate=JSON.parse(await readFile(new URL('./broadphase-v006.draft.json',import.meta.url)));
const old=JSON.parse(await readFile(new URL('./broadphase-v005.draft.json',import.meta.url)));
function vertices(glb) {
  const boxes=readIdentityMeshBounds(glb);assert.equal(boxes.length,16);
  const size=glb.readUInt32LE(12),doc=JSON.parse(glb.toString('utf8',20,20+size)),bin=28+size;
  const nodes=doc.nodes[doc.scenes[doc.scene].nodes[0]].children.map(i=>doc.nodes[i]).filter(n=>n.mesh!==undefined);
  assert.equal(nodes.length,16);
  return nodes.flatMap(node=>{
    const a=doc.accessors[doc.meshes[node.mesh].primitives[0].attributes.POSITION],v=doc.bufferViews[a.bufferView];
    const start=bin+(v.byteOffset??0)+(a.byteOffset??0);
    return Array.from({length:a.count},(_,i)=>[0,1,2].map(axis=>glb.readFloatLE(start+i*12+axis*4)));
  });
}
function contains(points,c,h,pad=0) {
  if(!Array.isArray(c)||c.length!==3||!c.every(Number.isFinite)||!Array.isArray(h)||h.length!==3||!h.every(x=>Number.isFinite(x)&&x>0))return false;
  return points.every(p=>p.every((x,i)=>x>=c[i]-h[i]+pad-1e-5 && x<=c[i]+h[i]-pad+1e-5));
}
test('v006 padded review envelope contains the actual static vertices; v005 draft does not',()=>{
  assert.equal(candidate.status,'review_only_not_runtime_not_accepted');
  assert.equal(createHash('sha256').update(bytes).digest('hex'),candidate.assetSha256);
  const points=vertices(bytes);assert.equal(points.length,128);
  assert.ok(contains(points,candidate.centerM,candidate.halfExtentsM,candidate.nominalPaddingM));
  assert.equal(contains(points,old.centerM,old.halfExtentsM),false);
  assert.equal(contains(points,candidate.centerM,[6.1,2.5,14.8]),false);
  assert.equal(contains(points,[0,0,0],candidate.halfExtentsM),false);
  assert.equal(contains(points,candidate.centerM,[6.1,NaN,14.91]),false);
  assert.throws(()=>vertices(bytes.subarray(0,100)));
});
