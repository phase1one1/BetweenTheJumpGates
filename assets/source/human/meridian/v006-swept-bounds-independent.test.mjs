import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const candidate=JSON.parse(await readFile(new URL('./v006-cockpit-decomposition.draft.json',import.meta.url)));
const corners=b=>[0,1,2,3,4,5,6,7].map(mask=>[0,1,2].map(i=>(mask&(1<<i))?b.max[i]:b.min[i]));
const points=candidate.groups.flatMap(corners);
const yaw=(p,a)=>[Math.cos(a)*p[0]+Math.sin(a)*p[2],p[1],-Math.sin(a)*p[0]+Math.cos(a)*p[2]];
const envelope=ps=>({min:[0,1,2].map(i=>Math.min(...ps.map(p=>p[i]))),max:[0,1,2].map(i=>Math.max(...ps.map(p=>p[i])))});
const inside=(p,b)=>p.every((n,i)=>n>=b.min[i]&&n<=b.max[i]);
test('yaw corner transform preserves squared radius and rotated endpoint bound misses a midpoint',()=>{
  for(const p of points){const q=yaw(p,Math.PI/2);assert.ok(Math.abs(q.reduce((s,x)=>s+x*x,0)-p.reduce((s,x)=>s+x*x,0))<1e-10);}
  const endpoints=envelope(points.flatMap(p=>[yaw(p,0),yaw(p,Math.PI)]));
  assert.ok(points.some(p=>!inside(yaw(p,Math.PI/2),endpoints)));
});
test('coordinatewise endpoint envelope differs from set union of endpoint boxes',()=>{
  const local={min:[0,0,0],max:[1,1,1]},left=local,right={min:[10,0,0],max:[11,1,1]};
  const middle=[5.5,0.5,0.5],merged=envelope([...corners(left),...corners(right)]);
  assert.equal(inside(middle,left)||inside(middle,right),false);assert.equal(inside(middle,merged),true);
});
test('endpoint pivot sphere sweep does not bound a curved detour',()=>{
  const r=Math.max(...points.map(p=>Math.hypot(...p))),start=[0,0,0],end=[1,0,0];
  const box={min:start.map((v,i)=>Math.min(v,end[i])-r),max:start.map((v,i)=>Math.max(v,end[i])+r)};
  assert.equal(inside([0,2*r+1,0],box),false);
});
