import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readIdentityMeshBounds,sampleBoxFrustum} from './cockpit-frustum-review.mjs';
const load=async version=>readIdentityMeshBounds(await readFile(new URL(`../../../runtime/human/meridian_light_freighter.blockout.${version}.glb`,import.meta.url)));
const at=(result,row,column)=>result.samples.find(s=>s.row===row&&s.column===column);

test('v002 roof blocks upper center and v003/v004 clear that ray',async()=>{
  const options={verticalFovRad:Math.PI/2,aspect:16/9,grid:9};
  const old=sampleBoxFrustum(await load('v002'),options);
  assert.ok(at(old,0,4).hits.includes('cockpit_roof'));
  assert.deepEqual(at(old,4,4).hits,[]);
  for(const version of ['v003','v004']) {
    const result=sampleBoxFrustum(await load(version),options);
    assert.deepEqual(at(result,0,4).hits,[]);
    assert.deepEqual(at(result,4,4).hits,[]);
  }
});
test('reports side and lower obstructions instead of declaring whole view clear',async()=>{
  const result=sampleBoxFrustum(await load('v004'),{verticalFovRad:Math.PI/2,aspect:16/9,grid:9});
  assert.ok(result.blocked>0);
  assert.ok(at(result,4,0).hits.includes('cockpit_port_frame'));
  assert.ok(at(result,8,4).hits.includes('cockpit_floor'));
});
test('nearby shifted camera pose can expose different roof obstruction',async()=>{
  const boxes=await load('v004');
  const shifted=sampleBoxFrustum(boxes,{origin:[0,2.15,-13.8],verticalFovRad:Math.PI/2,aspect:16/9,grid:9});
  assert.ok(at(shifted,0,4).hits.includes('cockpit_roof'));
});
test('rejects invalid sampling options and corrupted GLB',async()=>{
  for(const options of [{grid:1000},{grid:8},{aspect:Infinity},{verticalFovRad:Math.PI},{origin:[0,NaN,0]}]) assert.throws(()=>sampleBoxFrustum([],options));
  assert.throws(()=>readIdentityMeshBounds(Buffer.alloc(40)));
});
