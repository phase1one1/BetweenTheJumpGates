import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readIdentityMeshBounds} from './cockpit-frustum-review.mjs';
import {deriveCockpitDecomposition} from './v006-cockpit-decomposition.mjs';
const glb=await readFile(new URL('../../../runtime/human/meridian_light_freighter.blockout.v006.glb',import.meta.url));
const coarse=JSON.parse(await readFile(new URL('./v006-outward-decomposition.draft.json',import.meta.url)));
const candidate=JSON.parse(await readFile(new URL('./v006-cockpit-decomposition.draft.json',import.meta.url)));
const visual=readIdentityMeshBounds(glb),inside=(p,b)=>p.every((v,i)=>v>=b.min[i]&&v<=b.max[i]);
test('ten groups reproducibly and strictly cover every actual visual box',()=>{
  assert.deepEqual(deriveCockpitDecomposition(glb,coarse),candidate);assert.equal(candidate.groups.length,10);
  for(const g of candidate.groups)for(const name of g.members){const b=visual.find(x=>x.name===name);assert.ok(b);for(let i=0;i<3;i++){assert.ok(g.min[i]<=b.min[i]);assert.ok(g.max[i]>=b.max[i]);}}
  const gap=[0,1.5,-15];assert.ok(coarse.groups.some(g=>inside(gap,g)));assert.equal(candidate.groups.some(g=>inside(gap,g)),false);assert.equal(visual.some(g=>inside(gap,g)),false);
});
test('deterministic finite grid reports fewer visual false positives',()=>{
  let coarseExtra=0,candidateExtra=0;
  for(let x=-12;x<=12;x++)for(let y=-10;y<=10;y++)for(let z=-31;z<=29;z++){
    const point=[x/2,y/4,z/2],actual=visual.some(b=>inside(point,b));
    if(!actual&&coarse.groups.some(b=>inside(point,b)))coarseExtra++;
    if(!actual&&candidate.groups.some(b=>inside(point,b)))candidateExtra++;
  }
  assert.ok(candidateExtra<coarseExtra,`${candidateExtra} >= ${coarseExtra}`);
  console.log(`Review grid: coarse ${coarseExtra} and cockpit-separated ${candidateExtra} nonvisual samples`);
});
test('missing or altered source parts fail',()=>{
  const changed=structuredClone(coarse);changed.groups[0].members=[];assert.throws(()=>deriveCockpitDecomposition(glb,changed));
  const corrupt=Buffer.from(glb);corrupt[corrupt.length-1]^=1;assert.throws(()=>deriveCockpitDecomposition(corrupt,coarse));
});
