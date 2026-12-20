import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {readIdentityMeshBounds} from './cockpit-frustum-review.mjs';
const glb=await readFile(new URL('../../../runtime/human/meridian_light_freighter.blockout.v006.glb',import.meta.url));
const proposal=JSON.parse(await readFile(new URL('./v006-decomposition.draft.json',import.meta.url)));
const boxes=readIdentityMeshBounds(glb),eps=1e-5;
function check(groups){
  assert.equal(groups.length,6);const source=new Map(boxes.map(b=>[b.name,b]));
  assert.equal(source.size,16);const seen=new Set(),names=new Set();
  for(const group of groups){
    assert.ok(!names.has(group.name));names.add(group.name);
    assert.ok(group.min.length===3&&group.max.length===3&&group.min.every((x,i)=>Number.isFinite(x)&&Number.isFinite(group.max[i])&&x<group.max[i]));
    for(const name of group.members){
      assert.ok(source.has(name)&&!seen.has(name));seen.add(name);const part=source.get(name);
      assert.ok(part.min.every((v,i)=>v>=group.min[i]-eps&&part.max[i]<=group.max[i]+eps),`${group.name} does not cover ${name}`);
    }
  }
  assert.equal(seen.size,source.size);
}
const contains=(p,b)=>p.every((x,i)=>x>=b.min[i]-eps&&x<=b.max[i]+eps);
test('six grouped candidate boxes cover all sixteen v006 visual boxes',()=>{
  assert.equal(proposal.status,'review_only_not_runtime_not_accepted');
  assert.equal(createHash('sha256').update(glb).digest('hex'),proposal.assetSha256);check(proposal.groups);
  // These two samples expose both empty-space preservation and overfill.
  assert.equal(proposal.groups.some(b=>contains([0,0,13],b)),false);
  const cockpitPoint=[0,1.5,-15];assert.equal(proposal.groups.some(b=>contains(cockpitPoint,b)),true);
  assert.equal(boxes.some(b=>contains(cockpitPoint,b)),false);
});
test('missing members, duplicate assignments and undersized groups fail',()=>{
  let g=structuredClone(proposal.groups);g[0].members=[];assert.throws(()=>check(g));
  g=structuredClone(proposal.groups);g[1].members.push('central_hull');assert.throws(()=>check(g));
  g=structuredClone(proposal.groups);g[2].min[1]=-2.3;assert.throws(()=>check(g));
});
