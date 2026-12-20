// Static review geometry only; not a runtime collision or target-shape implementation.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {readIdentityMeshBounds} from './cockpit-frustum-review.mjs';
const hash='82f5b7bc9f65d7c59f59f6035d4de97dbf34c4947f74daaa1712ca1fe3bed74e';
const down=n=>{let v=Math.floor(n*100)/100;if(v>n)v=(Math.floor(n*100)-1)/100;return v===0?0:v;};
const up=n=>{let v=Math.ceil(n*100)/100;if(v<n)v=(Math.ceil(n*100)+1)/100;return v===0?0:v;};
export function deriveCockpitDecomposition(glb,coarse){
  if(createHash('sha256').update(glb).digest('hex')!==hash || coarse.assetSha256!==hash || coarse.status!=='review_only_not_runtime_not_accepted')throw new Error('Unexpected source');
  const visual=readIdentityMeshBounds(glb),lookup=new Map(visual.map(b=>[b.name,b]));
  if(visual.length!==16||lookup.size!==16||coarse.groups.length!==6)throw new Error('Unexpected group layout');
  const specs=coarse.groups.flatMap(g=>g.name==='cockpit'?g.members.map(name=>({name,members:[name]})):[{name:g.name,members:g.members}]);
  if(specs.length!==10||new Set(specs.map(g=>g.name)).size!==10)throw new Error('Unexpected cockpit grouping');
  const seen=new Set();
  const groups=specs.map(group=>{
    if(!Array.isArray(group.members)||!group.members.length)throw new Error('Empty group');
    const parts=group.members.map(name=>{if(!lookup.has(name)||seen.has(name))throw new Error('Missing or duplicate part');seen.add(name);return lookup.get(name);});
    const rawMin=[0,1,2].map(i=>Math.min(...parts.map(p=>p.min[i]))),rawMax=[0,1,2].map(i=>Math.max(...parts.map(p=>p.max[i])));
    const min=rawMin.map(down),max=rawMax.map(up);
    if(min.some((v,i)=>v>rawMin[i]||max[i]<rawMax[i]))throw new Error('Rounding error');
    return {...group,min,max};
  });
  if(seen.size!==16)throw new Error('Missing part');
  return {status:'review_only_not_runtime_not_accepted',asset:'assets/runtime/human/meridian_light_freighter.blockout.v006.glb',assetSha256:hash,rounding:'outward to 0.01 m grid from measured float32 bounds; no runtime margin',groups};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
  const glb=await readFile(new URL('../../../runtime/human/meridian_light_freighter.blockout.v006.glb',import.meta.url));
  const coarse=JSON.parse(await readFile(new URL('./v006-outward-decomposition.draft.json',import.meta.url)));
  console.log(JSON.stringify(deriveCockpitDecomposition(glb,coarse),null,2));
}
