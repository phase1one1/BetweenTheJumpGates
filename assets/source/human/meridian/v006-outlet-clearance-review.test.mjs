import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readIdentityMeshBounds} from './cockpit-frustum-review.mjs';

const glb=await readFile(new URL('../../../runtime/human/meridian_light_freighter.blockout.v006.glb',import.meta.url));
const oldBound=JSON.parse(await readFile(new URL('./broadphase-v005.draft.json',import.meta.url)));
const doc=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
const boxes=readIdentityMeshBounds(glb);
const pointIn=(p,b)=>p.every((x,i)=>x>=b.min[i]-1e-6 && x<=b.max[i]+1e-6);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} != ${b}`);
test('v006 socket points sit on the inlet faces of the two outlet plates',()=>{
  for(const [socketName,boxName,x] of [['engine_01','outlet_port',-3.2],['engine_02','outlet_starboard',3.2]]) {
    const socket=doc.nodes.find(n=>n.name===socketName),box=boxes.find(b=>b.name===boxName);
    assert.ok(socket && box);assert.deepEqual(socket.translation,[x,0,14]);assert.ok(pointIn(socket.translation,box));
    near(box.min[2],14);near(box.max[2],14.12);
    // Local +Z centerline exits a static box 0.12 m beyond this socket.
    near(box.max[2]-socket.translation[2],0.12);
    assert.equal(pointIn([x,0,14.13],box),false);
  }
});
test('v005 draft envelope misses v006 outlet geometry',()=>{
  const aftMax=Math.max(...boxes.map(b=>b.max[2]));
  const oldMax=oldBound.centerM[2]+oldBound.halfExtentsM[2];
  near(aftMax,14.12);near(oldMax,14.1);
  assert.ok(aftMax>oldMax);near(aftMax-oldMax,0.02);
});
