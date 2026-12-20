import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readIdentityMeshBounds,sampleBoxFrustum} from './cockpit-frustum-review.mjs';

const load=async version=>readIdentityMeshBounds(await readFile(new URL(`../../../runtime/human/meridian_light_freighter.blockout.${version}.glb`,import.meta.url)));
const at=(result,row,column)=>result.samples.find(s=>s.row===row&&s.column===column);

test('v005 reduces sampled wide-FOV obstructions while retaining side frame hits',async()=>{
  const options={verticalFovRad:Math.PI/2,aspect:16/9,grid:9};
  const before=sampleBoxFrustum(await load('v004'),options), after=sampleBoxFrustum(await load('v005'),options);
  assert.ok(after.blocked < before.blocked);
  assert.ok(at(after,4,0).hits.includes('cockpit_port_frame'));
  assert.ok(at(after,4,8).hits.includes('cockpit_starboard_frame'));
  assert.deepEqual(at(after,8,4).hits,[]);
});
test('v005 clears previously blocked upper-center ray from documented shifted eye',async()=>{
  const options={origin:[0,2.15,-13.8],verticalFovRad:Math.PI/2,aspect:16/9,grid:9};
  const before=sampleBoxFrustum(await load('v004'),options), after=sampleBoxFrustum(await load('v005'),options);
  assert.ok(at(before,0,4).hits.includes('cockpit_roof'));
  assert.ok(!at(after,0,4).hits.includes('cockpit_roof'));
});
