import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {deriveCockpitDecomposition} from './v006-cockpit-decomposition.mjs';
const glb=await readFile(new URL('../../../runtime/human/meridian_light_freighter.blockout.v006.glb',import.meta.url));
const coarse=JSON.parse(await readFile(new URL('./v006-outward-decomposition.draft.json',import.meta.url)));
const candidate=JSON.parse(await readFile(new URL('./v006-cockpit-decomposition.draft.json',import.meta.url)));
const corners=b=>[-1,1].flatMap(x=>[-1,1].flatMap(y=>[-1,1].map(z=>[x,y,z].map((s,i)=>s<0?b.min[i]:b.max[i]))));
const points=candidate.groups.flatMap(corners);
const transform=(p,angle,position)=>{const c=Math.cos(angle),s=Math.sin(angle);return [c*p[0]+s*p[2]+position[0],p[1]+position[1],-s*p[0]+c*p[2]+position[2]];};
const envelope=points=>({min:[0,1,2].map(i=>Math.min(...points.map(p=>p[i]))),max:[0,1,2].map(i=>Math.max(...points.map(p=>p[i])))});
const contains=(box,p)=>p.every((n,i)=>n>=box.min[i]-1e-10&&n<=box.max[i]+1e-10);
const start=[2,-1,3],end=[8,2,-4],position=t=>start.map((v,i)=>v+(end[i]-v)*t);
test('fixed-orientation translation lies inside union of endpoint AABBs',()=>{
  assert.deepEqual(deriveCockpitDecomposition(glb,coarse),candidate);
  const angle=Math.PI/4,box=envelope(points.flatMap(p=>[transform(p,angle,start),transform(p,angle,end)]));
  for(let i=0;i<=48;i++)for(const p of points)assert.ok(contains(box,transform(p,angle,position(i/48))));
});
test('endpoint-only rotating AABB can miss intermediate v006 geometry',()=>{
  const stationary=[0,0,0],box=envelope(points.flatMap(p=>[transform(p,0,stationary),transform(p,Math.PI,stationary)]));
  assert.ok(points.some(p=>!contains(box,transform(p,Math.PI/2,stationary))));
});
test('pivot-centered enclosing sphere covers sampled yaw and linear pivot motion',()=>{
  // Radius is the farthest candidate corner from the immutable local root.
  const radius=Math.max(...points.map(p=>Math.hypot(...p)));
  const swept={min:start.map((v,i)=>Math.min(v,end[i])-radius),max:start.map((v,i)=>Math.max(v,end[i])+radius)};
  for(let i=0;i<=48;i++)for(const p of points)assert.ok(contains(swept,transform(p,Math.PI*i/48,position(i/48))));
});
