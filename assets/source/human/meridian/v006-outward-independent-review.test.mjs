// Independent raw-position audit for one hash-bound fixture; not a GLB validator.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {deriveOutwardGroups} from './v006-outward-decomposition.mjs';
const glb=await readFile(new URL('../../../runtime/human/meridian_light_freighter.blockout.v006.glb',import.meta.url));
const expectedHash='82f5b7bc9f65d7c59f59f6035d4de97dbf34c4947f74daaa1712ca1fe3bed74e';
const read=async name=>JSON.parse(await readFile(new URL(name,import.meta.url),'utf8'));
const candidate=await read('./v006-outward-decomposition.draft.json'),template=await read('./v006-decomposition.draft.json');
// Direct fixture-specific position decode, separate from the generator's bounds helper.
const len=glb.readUInt32LE(12),doc=JSON.parse(glb.toString('utf8',20,20+len));
const bin=glb.subarray(28+len);const root=doc.nodes[doc.scenes[doc.scene].nodes[0]];
const parts=new Map();
for(const i of root.children){const node=doc.nodes[i];if(node.mesh===undefined)continue;
  assert.equal(node.matrix??node.translation??node.rotation??node.scale,undefined);
  const mesh=doc.meshes[node.mesh];assert.equal(mesh.primitives.length,1);
  const a=doc.accessors[mesh.primitives[0].attributes.POSITION],v=doc.bufferViews[a.bufferView];
  assert.equal(a.componentType,5126);assert.equal(a.type,'VEC3');assert.equal(v.byteStride,undefined);
  const start=(v.byteOffset??0)+(a.byteOffset??0),points=[];
  for(let p=0;p<a.count;p++)points.push([0,1,2].map(axis=>bin.readFloatLE(start+12*p+4*axis)));
  parts.set(node.name,points);
}
const inside=(point,box)=>point.every((x,i)=>x>=box.min[i]&&x<=box.max[i]);
test('hash-bound candidate strictly encloses every actual position vertex exactly once',()=>{
  assert.equal(createHash('sha256').update(glb).digest('hex'),expectedHash);
  assert.equal(candidate.assetSha256,expectedHash);assert.equal(parts.size,16);
  const seen=new Set();for(const group of candidate.groups)for(const member of group.members){
    assert.equal(seen.has(member),false,member);seen.add(member);const points=parts.get(member);assert.ok(points,member);
    for(const p of points)assert.ok(inside(p,group),`${member}: ${p}`);
  }assert.equal(seen.size,parts.size);
});
test('coarse cockpit group covers empty space between actual visual components',()=>{
  const group=candidate.groups.find(g=>g.name==='cockpit');const point=[0,1,-14];assert.ok(inside(point,group));
  for(const name of group.members){const points=parts.get(name);const bounds={min:[0,1,2].map(i=>Math.min(...points.map(p=>p[i]))),max:[0,1,2].map(i=>Math.max(...points.map(p=>p[i])))};assert.equal(inside(point,bounds),false,name);}
});
test('asset digest identifies fixture bytes, not group meaning or template choice',()=>{
  const modified=structuredClone(template);const moved=modified.groups[1].members.pop();modified.groups[0].members.push(moved);
  const result=deriveOutwardGroups(glb,modified);assert.equal(result.assetSha256,expectedHash);
  assert.notDeepEqual(result.groups,candidate.groups);
});
