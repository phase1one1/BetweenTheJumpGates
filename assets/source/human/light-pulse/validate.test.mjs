import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readIdentityMeshBounds} from '../meridian/cockpit-frustum-review.mjs';

const glb=await readFile(new URL('../../../runtime/human/light_pulse_cannon.blockout.v001.glb',import.meta.url));
function check(bytes) {
  const bounds=readIdentityMeshBounds(bytes), n=bytes.readUInt32LE(12),doc=JSON.parse(bytes.toString('utf8',20,20+n));
  const root=doc.nodes[doc.scenes[doc.scene].nodes[0]], nodes=root.children.map(i=>doc.nodes[i]);
  assert.equal(root.name,'weapon_root');
  assert.deepEqual(bounds.map(b=>b.name).sort(),['cannon_body','barrel','muzzle_collar','mount_bracket'].sort());
  for(const [name,expected] of Object.entries({mount_interface:[0,0,0],muzzle_01:[0,0,-3.6]})) {
    const found=nodes.filter(node=>node.name===name);assert.equal(found.length,1);assert.deepEqual(found[0].translation,expected);
    for(const key of ['matrix','rotation','scale','mesh'])assert.equal(found[0][key],undefined);
  }
  const bin=bytes.subarray(20+n+8); let count=0;
  for(const node of nodes.filter(x=>x.mesh!==undefined)) {
    const primitive=doc.meshes[node.mesh].primitives[0], p=doc.accessors[primitive.attributes.POSITION], i=doc.accessors[primitive.indices];
    assert.equal(i.type,'SCALAR');assert.equal(i.componentType,5123);assert.equal(i.count,36);
    const pv=doc.bufferViews[p.bufferView],iv=doc.bufferViews[i.bufferView],po=(pv.byteOffset??0)+(p.byteOffset??0),io=(iv.byteOffset??0)+(i.byteOffset??0);
    assert.ok(io+i.count*2<=(iv.byteOffset??0)+iv.byteLength && io+i.count*2<=bin.length);
    const vertices=Array.from({length:p.count},(_,a)=>[0,1,2].map(b=>bin.readFloatLE(po+a*12+b*4)));
    const indices=Array.from({length:i.count},(_,j)=>bin.readUInt16LE(io+j*2));assert.ok(indices.every(j=>j<vertices.length));
    for(let j=0;j<indices.length;j+=3) {
      const [a,b,c]=indices.slice(j,j+3).map(k=>vertices[k]),u=b.map((v,k)=>v-a[k]),v=c.map((v,k)=>v-a[k]);
      assert.ok(Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])>1e-6);count++;
    }
  }
  assert.equal(count,48);return doc;
}
function mutate(change){const n=glb.readUInt32LE(12),doc=JSON.parse(glb.toString('utf8',20,20+n));change(doc);const raw=Buffer.from(JSON.stringify(doc)),json=Buffer.alloc(Math.ceil(raw.length/4)*4,0x20);raw.copy(json);const h=Buffer.from(glb.subarray(0,20)),tail=glb.subarray(20+n);h.writeUInt32LE(20+json.length+tail.length,8);h.writeUInt32LE(json.length,12);return Buffer.concat([h,json,tail]);}
test('valid original blockout has four solid-volume meshes and defined mount/muzzle',()=>assert.doesNotThrow(()=>check(glb)));
test('rejects changed muzzle, missing mount and invalid/truncated data',()=>{
  assert.throws(()=>check(mutate(d=>{d.nodes.find(x=>x.name==='muzzle_01').translation[2]=3.6;})));
  assert.throws(()=>check(mutate(d=>{d.nodes.find(x=>x.name==='mount_interface').name='wrong';})));
  assert.throws(()=>check(glb.subarray(0,100)));
  const corrupted=Buffer.from(glb);corrupted.writeUInt16LE(999,corrupted.length-72);assert.throws(()=>check(corrupted));
});
