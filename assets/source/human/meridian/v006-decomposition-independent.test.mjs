// Strict local-space visual-bound observation, not a physical collision test.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {readIdentityMeshBounds} from './cockpit-frustum-review.mjs';

test('the tolerance permits small actual float32 undercoverage',async()=>{
  const glb=await readFile(new URL('../../../runtime/human/meridian_light_freighter.blockout.v006.glb',import.meta.url));
  const draft=JSON.parse(await readFile(new URL('./v006-decomposition.draft.json',import.meta.url)));
  assert.equal(createHash('sha256').update(glb).digest('hex'),draft.assetSha256);
  const bounds=new Map(readIdentityMeshBounds(glb).map(item=>[item.name,item]));
  let deficit=0;
  for(const group of draft.groups)for(const name of group.members){
    const part=bounds.get(name);assert.ok(part);
    for(let axis=0;axis<3;axis++)deficit=Math.max(deficit,group.min[axis]-part.min[axis],part.max[axis]-group.max[axis]);
  }
  assert.ok(deficit>0,'strict conservative coverage is not established');
  assert.ok(deficit<1e-5,'the fixture review tolerance covers this observed deficit');
});
