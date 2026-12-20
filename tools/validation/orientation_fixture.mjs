import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const file = new URL('../../assets/fixtures/orientation_fixture.glb', import.meta.url);
export function validateOrientationFixture(glb) {
assert.ok(Buffer.isBuffer(glb) && glb.length >= 28, 'Truncated GLB');
assert.equal(glb.toString('ascii', 0, 4), 'glTF');
assert.equal(glb.readUInt32LE(4), 2);
assert.equal(glb.readUInt32LE(8), glb.length);
const jsonLength = glb.readUInt32LE(12);
assert.equal(jsonLength % 4, 0);
assert.equal(glb.toString('ascii', 16, 20), 'JSON');
const doc = JSON.parse(glb.toString('utf8', 20, 20 + jsonLength));
const binHeader = 20 + jsonLength;
const binLength = glb.readUInt32LE(binHeader);
assert.equal(glb.toString('ascii', binHeader+4, binHeader+8), 'BIN\0');
assert.equal(binHeader + 8 + binLength, glb.length);
assert.equal(doc.asset.version, '2.0');
assert.equal(doc.buffers[0].byteLength, binLength);
const bin = glb.subarray(binHeader+8);
const root = doc.nodes[doc.scenes[doc.scene].nodes[0]];
assert.equal(root.name, 'fixture_root');
assert.equal(root.rotation, undefined);
assert.equal(root.scale, undefined);
assert.equal(root.translation, undefined);
assert.equal(root.matrix, undefined);
const children = root.children.map(i => doc.nodes[i]);
assert.equal(new Set(children.map(n => n.name)).size, children.length);
const sockets = {mount_weapon_01:[0.3,0,-0.2],engine_01:[0,0,0.35],cockpit_view:[0,0.2,-0.15]};
for (const [name,position] of Object.entries(sockets)) {
  assert.equal(children.filter(n => n.name === name).length, 1);
  const node = children.find(n => n.name === name);
  assert.deepEqual(node.translation,position);
  assert.equal(node.rotation,undefined);
  assert.equal(node.scale,undefined);
  assert.equal(node.matrix,undefined);
  assert.equal(node.mesh,undefined);
}
function viewBytes(accessor, stride) {
  const view = doc.bufferViews[accessor.bufferView];
  assert.equal(view.buffer,0);
  assert.ok((view.byteOffset ?? 0) + view.byteLength <= bin.length);
  const offset = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  assert.ok(offset + accessor.count * stride <= (view.byteOffset ?? 0) + view.byteLength);
  return offset;
}
const bounds = {};
let totalTriangles = 0;
for (const node of children.filter(n => n.mesh !== undefined)) {
  assert.equal(node.translation,undefined);
  assert.equal(node.rotation,undefined);
  assert.equal(node.scale,undefined);
  assert.equal(node.matrix,undefined);
  const primitive = doc.meshes[node.mesh].primitives[0];
  const positions = doc.accessors[primitive.attributes.POSITION];
  const indices = doc.accessors[primitive.indices];
  assert.equal(positions.componentType,5126); assert.equal(positions.type,'VEC3');
  assert.equal(indices.componentType,5123); assert.equal(indices.type,'SCALAR');
  assert.equal(indices.count % 3,0);
  const posOffset = viewBytes(positions,12), indexOffset = viewBytes(indices,2);
  const points = Array.from({length:positions.count},(_,i) => [0,1,2].map(j => bin.readFloatLE(posOffset+i*12+j*4)));
  assert.ok(points.flat().every(Number.isFinite));
  for (let axis=0;axis<3;axis++) {
    const actualMin = Math.min(...points.map(p=>p[axis]));
    const actualMax = Math.max(...points.map(p=>p[axis]));
    assert.ok(Math.abs(actualMin - positions.min[axis]) < 1e-6, `${node.name} minimum bound differs`);
    assert.ok(Math.abs(actualMax - positions.max[axis]) < 1e-6, `${node.name} maximum bound differs`);
  }
  const idx = Array.from({length:indices.count},(_,i)=>bin.readUInt16LE(indexOffset+i*2));
  assert.ok(idx.every(i => i < points.length));
  for (let i=0;i<idx.length;i+=3) {
    const [a,b,c] = idx.slice(i,i+3).map(j=>points[j]);
    const u = b.map((x,j)=>x-a[j]), v = c.map((x,j)=>x-a[j]);
    const cross = [u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    assert.ok(Math.hypot(...cross)>1e-6, `${node.name} has degenerate triangle`);
    totalTriangles++;
  }
  bounds[node.name] = points;
}
assert.equal(totalTriangles,16);
assert.ok(Math.min(...bounds.forward_minus_z.map(p=>p[2])) < -1.3);
assert.ok(Math.max(...bounds.right_plus_x.map(p=>p[0])) > 0.8);
assert.ok(Math.max(...bounds.up_plus_y.map(p=>p[1])) > 0.6);
assert.equal(Object.keys(bounds).length,4);
return {totalTriangles};
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const {totalTriangles} = validateOrientationFixture(await readFile(file));
  console.log(`Valid structural orientation fixture: ${totalTriangles} triangles; named anchors and asymmetric axes present.`);
}
