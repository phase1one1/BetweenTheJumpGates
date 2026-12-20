import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readIdentityMeshBounds} from '../meridian/cockpit-frustum-review.mjs';

const glb=await readFile(new URL('../../../runtime/human/cargo_scanner.blockout.v002.glb',import.meta.url));
function check(bytes) {
  const boxes=readIdentityMeshBounds(bytes),size=bytes.readUInt32LE(12),doc=JSON.parse(bytes.toString('utf8',20,20+size));
  const root=doc.nodes[doc.scenes[doc.scene].nodes[0]],children=root.children.map(i=>doc.nodes[i]);
  assert.equal(root.name,'scanner_root');
  assert.deepEqual(boxes.map(b=>b.name).sort(),['scanner_housing','aperture_housing','aperture_lens','mount_foot','bus_coupler'].sort());
  const lens=boxes.find(box=>box.name==='aperture_lens'),housing=boxes.find(box=>box.name==='aperture_housing');
  assert.ok(Math.abs(lens.min[2]-(-0.7))<1e-6);
  assert.ok(Math.abs(lens.max[2]-housing.min[2])<1e-6);
  assert.ok(lens.min[0]>housing.min[0] && lens.max[0]<housing.max[0] && lens.min[1]>housing.min[1] && lens.max[1]<housing.max[1]);
  for(const [name,translation] of Object.entries({install_origin:[0,0,0],sensor_aperture_01:[0,0,-0.7]})) {
    const found=children.filter(n=>n.name===name);assert.equal(found.length,1);assert.deepEqual(found[0].translation,translation);
    for(const key of ['matrix','rotation','scale','mesh'])assert.equal(found[0][key],undefined);
  }
  const bin=bytes.subarray(20+size+8);let triangles=0;
  for(const node of children.filter(n=>n.mesh!==undefined)) {
    const primitive=doc.meshes[node.mesh].primitives[0],p=doc.accessors[primitive.attributes.POSITION],i=doc.accessors[primitive.indices];
    assert.equal(i.type,'SCALAR');assert.equal(i.componentType,5123);assert.equal(i.count,36);
    const pv=doc.bufferViews[p.bufferView],iv=doc.bufferViews[i.bufferView],po=(pv.byteOffset??0)+(p.byteOffset??0),io=(iv.byteOffset??0)+(i.byteOffset??0);
    assert.ok(io+i.count*2<=(iv.byteOffset??0)+iv.byteLength && io+i.count*2<=bin.length);
    const points=Array.from({length:p.count},(_,a)=>[0,1,2].map(b=>bin.readFloatLE(po+a*12+b*4)));
    const ids=Array.from({length:i.count},(_,j)=>bin.readUInt16LE(io+j*2));assert.ok(ids.every(j=>j<points.length));
    for(let j=0;j<ids.length;j+=3){const [a,b,c]=ids.slice(j,j+3).map(k=>points[k]),u=b.map((v,k)=>v-a[k]),v=c.map((v,k)=>v-a[k]);assert.ok(Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])>1e-6);triangles++;}
  }
  assert.equal(triangles,60);
}
function mutate(change){const n=glb.readUInt32LE(12),doc=JSON.parse(glb.toString('utf8',20,20+n));change(doc);const raw=Buffer.from(JSON.stringify(doc)),json=Buffer.alloc(Math.ceil(raw.length/4)*4,0x20);raw.copy(json);const h=Buffer.from(glb.subarray(0,20)),tail=glb.subarray(20+n);h.writeUInt32LE(20+json.length+tail.length,8);h.writeUInt32LE(json.length,12);return Buffer.concat([h,json,tail]);}
test('scanner blockout has distinct parts and candidate anchors',()=>assert.doesNotThrow(()=>check(glb)));
test('rejects moved aperture, missing origin and corrupt binary',()=>{
  assert.throws(()=>check(mutate(d=>{d.nodes.find(n=>n.name==='sensor_aperture_01').translation[2]=0.7;})));
  assert.throws(()=>check(mutate(d=>{d.nodes.find(n=>n.name==='install_origin').name='missing';})));
  assert.throws(()=>check(glb.subarray(0,100)));
  const corrupt=Buffer.from(glb);corrupt.writeUInt16LE(999,corrupt.length-72);assert.throws(()=>check(corrupt));
});
test('rejects a lens that no longer fits the aperture',()=>{
  assert.throws(()=>check(mutate(d=>{d.nodes.find(n=>n.name==='aperture_lens').translation=[1,0,0];})));
  assert.throws(()=>check(mutate(d=>{d.nodes.find(n=>n.name==='aperture_lens').name='missing';})));
});
