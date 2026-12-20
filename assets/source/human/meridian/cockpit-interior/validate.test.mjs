import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readIdentityMeshBounds,sampleBoxFrustum} from '../cockpit-frustum-review.mjs';

const glb=await readFile(new URL('../../../../runtime/human/meridian_cockpit_interior.wip.v001.glb',import.meta.url));
const boxes=readIdentityMeshBounds(glb);
function intersectsSegment(origin,target,box) {
  let near=0,far=1;
  for(let i=0;i<3;i++) {
    const direction=target[i]-origin[i];
    if(Math.abs(direction)<1e-12) { if(origin[i]<box.min[i] || origin[i]>box.max[i]) return false; }
    else {const a=(box.min[i]-origin[i])/direction,b=(box.max[i]-origin[i])/direction;near=Math.max(near,Math.min(a,b));far=Math.min(far,Math.max(a,b));if(far<near)return false;}
  }
  return far>0;
}
test('interior has four separate finite procedural volumes and expected root',()=>{
  assert.deepEqual(boxes.map(b=>b.name).sort(),['console_body','console_display_marker','console_port_support','console_starboard_support'].sort());
  assert.ok(boxes.every(box=>box.min.every(Number.isFinite)&&box.max.every(Number.isFinite)));
  const n=glb.readUInt32LE(12),doc=JSON.parse(glb.toString('utf8',20,20+n));
  assert.equal(doc.nodes[doc.scenes[doc.scene].nodes[0]].name,'cockpit_interior_root');
  assert.equal(doc.meshes.length,4);
  const bin=glb.subarray(20+n+8);
  for(const mesh of doc.meshes) {
    const primitive=mesh.primitives[0], positions=doc.accessors[primitive.attributes.POSITION], indices=doc.accessors[primitive.indices];
    assert.equal(indices.count,36);assert.equal(indices.componentType,5123);assert.equal(indices.type,'SCALAR');
    const pv=doc.bufferViews[positions.bufferView],iv=doc.bufferViews[indices.bufferView];
    const po=(pv.byteOffset??0)+(positions.byteOffset??0),io=(iv.byteOffset??0)+(indices.byteOffset??0);
    assert.ok(io+indices.count*2<=(iv.byteOffset??0)+iv.byteLength && io+indices.count*2<=bin.length);
    const vertices=Array.from({length:positions.count},(_,i)=>[0,1,2].map(j=>bin.readFloatLE(po+i*12+j*4)));
    const ids=Array.from({length:indices.count},(_,i)=>bin.readUInt16LE(io+i*2));assert.ok(ids.every(i=>i<vertices.length));
    for(let i=0;i<ids.length;i+=3) {
      const [a,b,c]=ids.slice(i,i+3).map(j=>vertices[j]),u=b.map((v,j)=>v-a[j]),v=c.map((v,j)=>v-a[j]);
      assert.ok(Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])>1e-6);
    }
  }
});
test('baseline and shifted eyes preserve 0.8 rad sampled view and diagnostic target rays',()=>{
  for(const eye of [[0,2,-14],[0,2.15,-13.8]]) {
    assert.equal(sampleBoxFrustum(boxes,{origin:eye,verticalFovRad:0.8,aspect:16/9,grid:9}).blocked,0);
    for(const y of [-4,0,2,4,8]) for(const x of [-12,-6,0,6,12]) {
      assert.ok(boxes.every(box=>!intersectsSegment(eye,[x,y,-34],box)),`target (${x},${y}) blocked`);
    }
  }
});
test('wide FOV intentionally contains lower console framing but retains central ray',()=>{
  const sampled=sampleBoxFrustum(boxes,{origin:[0,2,-14],verticalFovRad:Math.PI/2,aspect:16/9,grid:9});
  assert.equal(sampled.samples.find(s=>s.row===4&&s.column===4).hits.length,0);
  assert.ok(sampled.samples.find(s=>s.row===8&&s.column===4).hits.includes('console_body'));
});
