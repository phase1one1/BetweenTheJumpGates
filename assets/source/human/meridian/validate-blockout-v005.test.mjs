import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateBlockout,isForwardRayClear} from './validate-blockout-v005.mjs';

const glb=await readFile(new URL('../../../runtime/human/meridian_light_freighter.blockout.v005.glb',import.meta.url));
function mutate(change) {
  const size=glb.readUInt32LE(12), doc=JSON.parse(glb.toString('utf8',20,20+size)); change(doc);
  const raw=Buffer.from(JSON.stringify(doc)), json=Buffer.alloc(Math.ceil(raw.length/4)*4,0x20); raw.copy(json);
  const head=Buffer.from(glb.subarray(0,20)), tail=glb.subarray(20+size);head.writeUInt32LE(20+json.length+tail.length,8);head.writeUInt32LE(json.length,12);
  return Buffer.concat([head,json,tail]);
}
test('real blockout has geometry, open forward ray and expected sockets',()=>assert.equal(validateBlockout(glb).triangles,168));
test('rejects moved socket, mirrored root, missing named node and truncated buffer',()=>{
  assert.throws(()=>validateBlockout(mutate(d=>{d.nodes.find(n=>n.name==='mount_nose_a').translation[2]=15;})));
  assert.throws(()=>validateBlockout(mutate(d=>{d.nodes[0].scale=[1,1,-1];})));
  assert.throws(()=>validateBlockout(mutate(d=>{d.nodes.find(n=>n.name==='engine_02').name='engine_01';})));
  assert.throws(()=>validateBlockout(glb.subarray(0,100)));
});
test('rejects missing or moved cargo retention geometry',()=>{
  assert.throws(()=>validateBlockout(mutate(d=>{d.nodes.find(n=>n.name==='cargo_rail_port_forward').name='missing_rail';})));
  assert.throws(()=>validateBlockout(mutate(d=>{d.nodes.find(n=>n.name==='cargo_rail_starboard_aft').translation=[0,-1,0];})));
});
test('detects a box obstructing the forward camera ray',()=>{
  assert.equal(isForwardRayClear({blocker:[[-2,0,-16],[2,2.4,-10]]},[0,2,-14]),false);
  assert.equal(isForwardRayClear({behind:[[-2,0,-10],[2,2.4,-8]]},[0,2,-14]),true);
  const oldRoof={roof:[[-1.7,2.2,-16],[1.7,2.4,-10]]};
  const newRoof={roof:[[-1.7,2.2,-14.15],[1.7,2.4,-10]]};
  assert.equal(isForwardRayClear(oldRoof,[0,2,-14],0.5),false);
  assert.equal(isForwardRayClear(newRoof,[0,2,-14],1),true);
  assert.equal(isForwardRayClear(newRoof,[0,2,-14],2),false);
  assert.throws(()=>validateBlockout(mutate(d=>{
    const index=d.nodes.find(n=>n.name==='cockpit_floor').mesh;
    d.nodes.find(n=>n.name==='cockpit_floor').mesh=d.nodes.find(n=>n.name==='central_hull').mesh;
    d.nodes.find(n=>n.name==='central_hull').mesh=index;
  })));
});
