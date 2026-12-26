import assert from 'node:assert/strict';
import test from 'node:test';
import {newGroundHits} from './ground-hits.js';

test('a hit on the ground is drawn once, other impacts never, and old ids are forgotten',()=>{
  const seen=new Set(),hit=(id,extra={})=>({id,ground:true,x:1,y:2,z:3,...extra});
  assert.deepEqual(newGroundHits([hit(1),{id:2,x:0,y:0,z:0},hit(3,{x:NaN})],seen).map(row=>row.id),[1]);
  assert.deepEqual(newGroundHits([hit(1),hit(4)],seen).map(row=>row.id),[4]);
  assert.equal(newGroundHits(undefined,seen).length,0);assert.equal(seen.size,0);
});
