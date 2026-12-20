import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readIdentityMeshBounds} from '../../meridian/cockpit-frustum-review.mjs';

const glb=await readFile(new URL('../../../../runtime/human/light_pulse_support.wip.v001.glb',import.meta.url));
test('support geometry and independent mount markers match candidate positions',()=>{
  const boxes=readIdentityMeshBounds(glb);
  assert.deepEqual(boxes.map(b=>b.name).sort(),['support_pylon','support_top_plate']);
  const pylon=boxes.find(b=>b.name==='support_pylon');
  assert.ok(Math.abs(pylon.min[1]-0.3)<1e-6);assert.ok(Math.abs(pylon.max[1]-1)<1e-6);
  const length=glb.readUInt32LE(12),doc=JSON.parse(glb.toString('utf8',20,20+length));
  const root=doc.nodes[doc.scenes[doc.scene].nodes[0]],children=root.children.map(i=>doc.nodes[i]);
  assert.equal(root.name,'support_root');
  for(const [name,position] of Object.entries({weapon_attach:[0,0,0],hull_contact_visual:[0,1,0]})) {
    const nodes=children.filter(n=>n.name===name);assert.equal(nodes.length,1);assert.deepEqual(nodes[0].translation,position);
    for(const key of ['rotation','scale','matrix','mesh'])assert.equal(nodes[0][key],undefined);
  }
  // Under the documented identity adapter and socket y=-1, pylon endpoints
  // meet cannon body top y=-0.7 and cockpit floor bottom y=0 as planes.
  assert.ok(Math.abs((-1+pylon.min[1])-(-0.7))<1e-6);
  assert.ok(Math.abs((-1+pylon.max[1])-0)<1e-6);
});
