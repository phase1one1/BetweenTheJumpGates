import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const glb=await readFile(new URL('../../assets/fixtures/rotated_socket_fixture.glb',import.meta.url));
function documentAndBytes(bytes) {
  assert.equal(bytes.toString('ascii',0,4),'glTF'); assert.equal(bytes.readUInt32LE(4),2); assert.equal(bytes.readUInt32LE(8),bytes.length);
  const n=bytes.readUInt32LE(12);assert.equal(n%4,0);assert.equal(bytes.toString('ascii',16,20),'JSON');
  const doc=JSON.parse(bytes.toString('utf8',20,20+n)), off=20+n;
  assert.equal(bytes.toString('ascii',off+4,off+8),'BIN\0');assert.equal(off+8+bytes.readUInt32LE(off),bytes.length);
  return {doc,bin:bytes.subarray(off+8)};
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);
function multiply(a,b){const [x,y,z,w]=a,[X,Y,Z,W]=b;return [w*X+x*W+y*Z-z*Y,w*Y-x*Z+y*W+z*X,w*Z+x*Y-y*X+z*W,w*W-x*X-y*Y-z*Z];}
function rotate(q,v){const inverse=[-q[0],-q[1],-q[2],q[3]],r=multiply(multiply(q,[...v,0]),inverse);return r.slice(0,3);}
function compose(parent,child){const shifted=rotate(parent.q,child.t);return {t:parent.t.map((x,i)=>x+shifted[i]),q:multiply(parent.q,child.q)};}
function transform(node){return {t:node.translation??[0,0,0],q:node.rotation??[0,0,0,1]};}
function validate(bytes,ship={t:[0,0,0],q:[0,0,0,1]}) {
  const {doc,bin}=documentAndBytes(bytes);assert.equal(doc.asset.version,'2.0');assert.equal(doc.buffers[0].byteLength,bin.length);
  const root=doc.nodes[doc.scenes[doc.scene].nodes[0]];assert.equal(root.name,'ship_root');
  for(const field of ['translation','rotation','scale','matrix'])assert.equal(root[field],undefined);
  const marker=doc.nodes[root.children.find(i=>doc.nodes[i].name==='asymmetric_marker')];
  const mount=doc.nodes[root.children.find(i=>doc.nodes[i].name==='mount_weapon_01')];
  const adapter=doc.nodes[mount.children[0]], muzzle=doc.nodes[adapter.children[0]];
  assert.equal(adapter.name,'outfit_adapter');assert.equal(muzzle.name,'muzzle_01');
  assert.deepEqual(mount.translation,[2,1,-3]);assert.deepEqual(adapter.translation,[0,0,-0.5]);assert.deepEqual(muzzle.translation,[0,0,-1]);
  const q=Math.SQRT1_2;assert.deepEqual(mount.rotation,[0,q,0,q]);assert.deepEqual(adapter.rotation,[0,-q,0,q]);
  for(const node of [mount,adapter,muzzle]){assert.equal(node.scale,undefined);assert.equal(node.matrix,undefined);}
  const p=doc.meshes[marker.mesh].primitives[0], pos=doc.accessors[p.attributes.POSITION], ids=doc.accessors[p.indices];
  assert.equal(pos.count,4);assert.equal(pos.type,'VEC3');assert.equal(pos.componentType,5126);assert.equal(ids.count,12);assert.equal(ids.componentType,5123);
  const pv=doc.bufferViews[pos.bufferView],iv=doc.bufferViews[ids.bufferView];
  assert.ok((pv.byteOffset??0)+pv.byteLength<=bin.length && (iv.byteOffset??0)+iv.byteLength<=bin.length);
  const offset=(pv.byteOffset??0)+(pos.byteOffset??0), indexOffset=(iv.byteOffset??0)+(ids.byteOffset??0);
  assert.ok(offset+pos.count*12<=(pv.byteOffset??0)+pv.byteLength && indexOffset+ids.count*2<=(iv.byteOffset??0)+iv.byteLength);
  const pts=Array.from({length:4},(_,i)=>[0,1,2].map(j=>bin.readFloatLE(offset+i*12+j*4)));
  assert.ok(pts.flat().every(Number.isFinite));assert.deepEqual(pts[0],[0,0,-2]);assert.deepEqual(pts[1],[1,0,1]);assert.deepEqual(pts[2],[-0.5,0,1]);
  const inds=Array.from({length:12},(_,i)=>bin.readUInt16LE(indexOffset+i*2));assert.ok(inds.every(i=>i<pts.length));
  for(let i=0;i<inds.length;i+=3){const [a,b,c]=inds.slice(i,i+3).map(j=>pts[j]);const u=b.map((n,j)=>n-a[j]),v=c.map((n,j)=>n-a[j]);assert.ok(Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])>1e-6);}
  const world=compose(compose(compose(ship,transform(mount)),transform(adapter)),transform(muzzle));
  return {point:world.t,direction:rotate(world.q,[0,0,-1])};
}
function mutate(change){const n=glb.readUInt32LE(12),doc=JSON.parse(glb.toString('utf8',20,20+n));change(doc);const raw=Buffer.from(JSON.stringify(doc)),json=Buffer.alloc(Math.ceil(raw.length/4)*4,0x20);raw.copy(json);const h=Buffer.from(glb.subarray(0,20)),tail=glb.subarray(20+n);h.writeUInt32LE(20+json.length+tail.length,8);h.writeUInt32LE(json.length,12);return Buffer.concat([h,json,tail]);}
test('offset rotated hierarchy yields stated identity-world muzzle transform',()=>{
  const out=validate(glb);out.point.forEach((v,i)=>near(v,[1.5,1,-4][i]));out.direction.forEach((v,i)=>near(v,[0,0,-1][i]));
});
test('ship world transform composes after local offsets and rotations',()=>{
  const out=validate(glb,{t:[10,0,20],q:[0,1,0,0]});out.point.forEach((v,i)=>near(v,[8.5,1,24][i]));out.direction.forEach((v,i)=>near(v,[0,0,1][i]));
});
test('rejects altered rotation, offset and truncated binary',()=>{
  assert.throws(()=>validate(mutate(d=>{d.nodes[2].rotation=[0,0,0,1];})));
  assert.throws(()=>validate(mutate(d=>{d.nodes[3].translation=[0,0,0];})));
  assert.throws(()=>validate(glb.subarray(0,40)));
});
