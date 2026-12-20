import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {assessQuarantineTopology} from './markab-quarantine-review.mjs';

const galaxy=JSON.parse(await readFile(new URL('../../content/systems/launch40.json',import.meta.url)));
const nodes=galaxy.systems.map(s=>s.key), markab=galaxy.systems.find(s=>s.id==='markab');
test('static Markab isolation does not disconnect other baseline nodes',()=>{
  assert.equal(markab.key,33);
  // 41 nodes since Coriana (key 41) joined the baseline.
  assert.deepEqual(assessQuarantineTopology(nodes,galaxy.edges,1,markab.key),{baselineReachable:41,quarantinedInitiallyReachable:true,otherNewlyUnreachable:[]});
  assert.ok(galaxy.edges.some(([a,b])=>(a===32&&b===33)||(a===33&&b===32)));
});
test('detects a new branch depending on Markab and rejects malformed topology',()=>{
  const changed=galaxy.edges.filter(([a,b])=>!([a,b].includes(32)&&[a,b].includes(34)));
  changed.push([33,34]);
  assert.deepEqual(assessQuarantineTopology(nodes,changed,1,33).otherNewlyUnreachable,[34]);
  assert.throws(()=>assessQuarantineTopology(nodes,[...galaxy.edges,[33,33]],1,33));
  assert.throws(()=>assessQuarantineTopology(nodes,[...galaxy.edges,[33,32]],1,33));
  assert.throws(()=>assessQuarantineTopology(nodes,galaxy.edges,33,33));
});
