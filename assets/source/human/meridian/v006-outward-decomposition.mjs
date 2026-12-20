// Review-only v006 geometry derivation; not a physics or pack implementation.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {readIdentityMeshBounds} from './cockpit-frustum-review.mjs';
const digest='82f5b7bc9f65d7c59f59f6035d4de97dbf34c4947f74daaa1712ca1fe3bed74e';
const below=n=>{let x=Math.floor(n*100)/100;if(x>n)x=(Math.floor(n*100)-1)/100;return x===0?0:x;};
const above=n=>{let x=Math.ceil(n*100)/100;if(x<n)x=(Math.ceil(n*100)+1)/100;return x===0?0:x;};
export function deriveOutwardGroups(glb,template){
  if(createHash('sha256').update(glb).digest('hex')!==digest)throw new Error('Unexpected v006 bytes');
  const boxes=readIdentityMeshBounds(glb),byName=new Map(boxes.map(b=>[b.name,b])),seen=new Set(),groupNames=new Set();
  if(template?.asset!=='assets/runtime/human/meridian_light_freighter.blockout.v006.glb'||template.assetSha256!==digest||template.status!=='review_only_not_runtime_not_accepted'||boxes.length!==16||byName.size!==16||!Array.isArray(template.groups)||template.groups.length!==6)throw new Error('Invalid parts or groups');
  const groups=template.groups.map(group=>{
    if(typeof group.name!=='string'||groupNames.has(group.name)||!Array.isArray(group.members)||!group.members.length)throw new Error('Invalid group');
    groupNames.add(group.name);const members=group.members.map(name=>{
      if(!byName.has(name)||seen.has(name))throw new Error('Unknown or duplicate part');seen.add(name);return byName.get(name);
    });
    const rawMin=[0,1,2].map(i=>Math.min(...members.map(p=>p.min[i]))),rawMax=[0,1,2].map(i=>Math.max(...members.map(p=>p.max[i])));
    const min=rawMin.map(below),max=rawMax.map(above);
    if(min.some((v,i)=>v>rawMin[i]||max[i]<rawMax[i]))throw new Error('Rounding failed');
    return {name:group.name,members:[...group.members],min,max};
  });
  if(seen.size!==16)throw new Error('Missing part');
  return {status:'review_only_not_runtime_not_accepted',asset:template.asset,assetSha256:digest,rounding:'outward to 0.01 m grid from measured float32 bounds; no runtime margin',groups};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
  const glb=await readFile(new URL('../../../runtime/human/meridian_light_freighter.blockout.v006.glb',import.meta.url));
  const template=JSON.parse(await readFile(new URL('./v006-decomposition.draft.json',import.meta.url)));
  console.log(JSON.stringify(deriveOutwardGroups(glb,template),null,2));
}
