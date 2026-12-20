// Independent raw-vertex audit of the single reviewed GLB, not a glTF validator.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {deriveCockpitDecomposition} from './v006-cockpit-decomposition.mjs';
const glb=await readFile(new URL('../../../runtime/human/meridian_light_freighter.blockout.v006.glb',import.meta.url));
const read=async name=>JSON.parse(await readFile(new URL(name,import.meta.url),'utf8'));
const candidate=await read('./v006-cockpit-decomposition.draft.json'),coarse=await read('./v006-outward-decomposition.draft.json');
const hash='82f5b7bc9f65d7c59f59f6035d4de97dbf34c4947f74daaa1712ca1fe3bed74e';
const jsonLength=glb.readUInt32LE(12),doc=JSON.parse(glb.toString('utf8',20,20+jsonLength)),bin=glb.subarray(28+jsonLength);
const root=doc.nodes[doc.scenes[doc.scene].nodes[0]],parts=new Map();
for(const i of root.children){const node=doc.nodes[i];if(node.mesh===undefined)continue;
  assert.equal(node.matrix??node.translation??node.rotation??node.scale,undefined);
  const primitive=doc.meshes[node.mesh].primitives;assert.equal(primitive.length,1);
  const a=doc.accessors[primitive[0].attributes.POSITION],v=doc.bufferViews[a.bufferView];
  assert.equal(a.componentType,5126);assert.equal(a.type,'VEC3');assert.equal(v.byteStride,undefined);
  const start=(v.byteOffset??0)+(a.byteOffset??0),points=[];
  for(let j=0;j<a.count;j++)points.push([0,1,2].map(k=>bin.readFloatLE(start+j*12+k*4)));
  parts.set(node.name,points);
}
const inside=(p,b)=>p.every((v,i)=>v>=b.min[i]&&v<=b.max[i]);
const visual=[...parts.values()].map(points=>({min:[0,1,2].map(i=>Math.min(...points.map(p=>p[i]))),max:[0,1,2].map(i=>Math.max(...points.map(p=>p[i])))}));
test('actual vertices of all 16 parts are strictly enclosed by the candidate groups',()=>{
  assert.equal(createHash('sha256').update(glb).digest('hex'),hash);assert.equal(candidate.assetSha256,hash);
  const seen=new Set();for(const g of candidate.groups)for(const name of g.members){assert.equal(seen.has(name),false);seen.add(name);assert.ok(parts.has(name));for(const p of parts.get(name))assert.ok(inside(p,g),`${name}: ${p}`);}
  assert.equal(parts.size,16);assert.equal(seen.size,16);assert.equal(candidate.groups.length,10);
});
test('independent finite grid reproduces reported counts, not volumes',()=>{
  let a=0,b=0;for(let x=-12;x<=12;x++)for(let y=-10;y<=10;y++)for(let z=-31;z<=29;z++){
    const p=[x/2,y/4,z/2];if(visual.some(v=>inside(p,v)))continue;
    a+=Number(coarse.groups.some(v=>inside(p,v)));b+=Number(candidate.groups.some(v=>inside(p,v)));
  }assert.equal(a,1005);assert.equal(b,520);
});
test('asset digest does not bind semantic group membership',()=>{
  const changed=structuredClone(coarse),core=changed.groups.find(g=>g.name==='core'),cockpit=changed.groups.find(g=>g.name==='cockpit');
  [core.members[0],cockpit.members[0]]=[cockpit.members[0],core.members[0]];
  const result=deriveCockpitDecomposition(glb,changed);assert.equal(result.assetSha256,hash);assert.notDeepEqual(result.groups,candidate.groups);
});
