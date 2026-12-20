// Every restricted system has its own chart position, off its road's origin, clear of every public system and of the other restricted ones.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {arrange,restrictedPlacement} from './galaxy-map.js';
import {restrictedRecords,restrictedChartOffsets} from '../../packages/sim/compact-routes.mjs';

test('each restricted system has a chart offset and a position distinct from every other node',()=>{
  const publicNodes=arrange(),placed=restrictedPlacement(publicNodes);
  assert.deepEqual([...placed.keys()].sort(),restrictedRecords.map(row=>row[1]).sort());
  for(const row of restrictedRecords)assert.ok(restrictedChartOffsets[row[1]],row[1]+' has chart coordinates');
  const everyone=[...publicNodes.values(),...placed.values()];
  for(const node of placed.values())
    for(const other of everyone) {
      if(other===node)continue;
      assert.ok(Math.hypot(node.x-other.x,node.y-other.y)>=30,node.id+' is clear of '+other.id);
    }
});

test('a road starts at its origin: the Vorlon road off Valen’s Passage, Z’ha’dum off Sigma 957, the Rim off Farpoint Relay',()=>{
  const publicNodes=arrange(),placed=restrictedPlacement(publicNodes);
  for(const [from,id] of restrictedRecords) {
    const origin=publicNodes.get(from)??placed.get(from),node=placed.get(id);
    assert.ok(Math.hypot(node.x-origin.x,node.y-origin.y)<=90,id+' sits near '+from);
  }
});
