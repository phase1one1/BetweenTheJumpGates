import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readIdentityMeshBounds,sampleBoxFrustum} from './cockpit-frustum-review.mjs';

const load=async revision=>readIdentityMeshBounds(await readFile(new URL(`../../../runtime/human/meridian_light_freighter.blockout.${revision}.glb`,import.meta.url)));
test('v006 preserves v005 sampled cockpit ray outcomes at two eyes and FOVs',async()=>{
  const old=await load('v005'),current=await load('v006');
  assert.equal(current.length,old.length+2);
  for(const origin of [[0,2,-14],[0,2.15,-13.8]]) for(const verticalFovRad of [0.8,Math.PI/2]){
    const options={origin,verticalFovRad,aspect:16/9,grid:9};
    const before=sampleBoxFrustum(old,options),after=sampleBoxFrustum(current,options);
    assert.deepEqual(after.samples,before.samples);
    assert.equal(after.blocked,before.blocked);
  }
});
test('comparison detects a new obstruction in front of the sampled eye',async()=>{
  const old=await load('v005');
  const options={origin:[0,2,-14],verticalFovRad:Math.PI/2,aspect:16/9,grid:9};
  const before=sampleBoxFrustum(old,options);
  const obstructed=sampleBoxFrustum([...old,{name:'hypothetical_blocker',min:[-1,1,-16],max:[1,3,-15]}],options);
  assert.notDeepEqual(obstructed.samples,before.samples);
  assert.ok(obstructed.samples.find(s=>s.row===4&&s.column===4).hits.includes('hypothetical_blocker'));
});
