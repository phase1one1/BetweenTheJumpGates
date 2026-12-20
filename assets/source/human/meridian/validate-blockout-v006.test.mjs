import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readIdentityMeshBounds} from './cockpit-frustum-review.mjs';
import {validateBlockout} from './validate-blockout-v005.mjs';

const previous=await readFile(new URL('../../../runtime/human/meridian_light_freighter.blockout.v005.glb',import.meta.url));
const current=await readFile(new URL('../../../runtime/human/meridian_light_freighter.blockout.v006.glb',import.meta.url));
const doc=bytes=>JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
function check(oldBytes,newBytes){
  validateBlockout(oldBytes);
  const a=doc(oldBytes),b=doc(newBytes), oldBoxes=readIdentityMeshBounds(oldBytes), newBoxes=readIdentityMeshBounds(newBytes);
  assert.equal(newBoxes.length,16);assert.deepEqual(newBoxes.slice(0,14),oldBoxes);
  const near=(actual,expected)=>actual.forEach((v,i)=>assert.ok(Math.abs(v-expected[i])<1e-5));
  for(const [name,min,max] of [['outlet_port',[-3.85,-0.8,14],[-2.55,0.8,14.12]],['outlet_starboard',[2.55,-0.8,14],[3.85,0.8,14.12]]]) {
    const box=newBoxes.find(x=>x.name===name);assert.ok(box);near(box.min,min);near(box.max,max);
  }
  const getSockets=d=>d.nodes.filter(n=>['mount_nose_a','mount_rack_a','cockpit_view','engine_01','engine_02'].includes(n.name));
  assert.deepEqual(getSockets(b),getSockets(a));assert.equal(getSockets(b).length,5);
  for(const socket of getSockets(b)) assert.ok(b.nodes[0].children.includes(b.nodes.indexOf(socket)));
  assert.deepEqual(b.materials.slice(0,14),a.materials);
  for(const name of ['outlet_port','outlet_starboard']) {
    const node=b.nodes.find(n=>n.name===name),primitive=b.meshes[node.mesh].primitives[0],index=b.accessors[primitive.indices];
    assert.equal(index.count,36);assert.equal(index.componentType,5123);assert.deepEqual(b.materials[primitive.material].pbrMetallicRoughness.baseColorFactor,[0.08,0.25,0.35,1]);
  }
}
test('v006 adds two aft outlet plates while retaining v005 bounds, materials and sockets',()=>check(previous,current));
test('truncated or malformed v006 is rejected',()=>assert.throws(()=>check(previous,current.subarray(0,100))));
