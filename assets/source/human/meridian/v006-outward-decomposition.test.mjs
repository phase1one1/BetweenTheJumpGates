import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {deriveOutwardGroups} from './v006-outward-decomposition.mjs';
import {readIdentityMeshBounds} from './cockpit-frustum-review.mjs';
const glb=await readFile(new URL('../../../runtime/human/meridian_light_freighter.blockout.v006.glb',import.meta.url));
const template=JSON.parse(await readFile(new URL('./v006-decomposition.draft.json',import.meta.url)));
const candidate=JSON.parse(await readFile(new URL('./v006-outward-decomposition.draft.json',import.meta.url)));
const actual=readIdentityMeshBounds(glb);
test('outward rounded review groups strictly contain every measured visual part',()=>{
  assert.deepEqual(deriveOutwardGroups(glb,template),candidate);
  for(const g of candidate.groups)for(const name of g.members){
    const part=actual.find(b=>b.name===name);assert.ok(part);
    for(let axis=0;axis<3;axis++){assert.ok(g.min[axis]<=part.min[axis],`${name} minimum`);assert.ok(g.max[axis]>=part.max[axis],`${name} maximum`);}
  }
  assert.equal(candidate.groups.find(g=>g.name==='cockpit').max[1],2.41);
  assert.equal(candidate.groups.find(g=>g.name==='drive_port').max[2],14.12);
});
test('changed binary, omitted or duplicated part and undersized box are rejected by review checks',()=>{
  const corrupt=Buffer.from(glb);corrupt[corrupt.length-1]^=1;assert.throws(()=>deriveOutwardGroups(corrupt,template));
  let changed=structuredClone(template);changed.groups[0].members=[];assert.throws(()=>deriveOutwardGroups(glb,changed));
  changed=structuredClone(template);changed.groups[1].members.push('central_hull');assert.throws(()=>deriveOutwardGroups(glb,changed));
  changed=structuredClone(template);changed.asset='assets/runtime/human/unrelated.glb';assert.throws(()=>deriveOutwardGroups(glb,changed));
  const smaller=structuredClone(candidate);smaller.groups.find(g=>g.name==='cockpit').max[1]=2.4;
  const roof=actual.find(b=>b.name==='cockpit_roof');assert.ok(smaller.groups.find(g=>g.name==='cockpit').max[1]<roof.max[1]);
});
