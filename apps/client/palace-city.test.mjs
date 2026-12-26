import assert from 'node:assert/strict';
import {test} from 'node:test';
import {avenueDistance,coastDistance,inPrecinct,landNear,palaceHouses,palaceTrees,quarters,quay} from './palace-city.mjs';
import {palaceLayout,palaceTargets} from '../../packages/sim/palace-site.mjs';

test('the capital is a crowd of low houses on dry land, clear of the palace and the avenues',()=>{
  assert.ok(palaceHouses().length>=1500,`${palaceHouses().length} houses`);
  const low=palaceHouses().filter(h=>h.height<=13);
  assert.ok(low.length>palaceHouses().length*.9);
  const tallest=Math.max(...palaceLayout.spires.map(s=>s.height));
  for(const h of palaceHouses()){
    assert.ok([h.x,h.z,h.width,h.depth,h.height,h.turn].every(Number.isFinite));
    assert.ok(landNear(h.x,h.z)>.5&&coastDistance(h.x,h.z)>h.width/2,`house in the sea at ${h.x}, ${h.z}`);
    assert.ok(!inPrecinct(h.x,h.z,5),`house on the terraces at ${h.x}, ${h.z}`);
    assert.ok(h.plaza||avenueDistance(h.x,h.z)>0,`house on an avenue at ${h.x}, ${h.z}`);
    assert.ok(h.height<tallest);
  }
  assert.ok(quay().length>50);assert.ok(palaceTrees().length>500);
});

test('every quarter is built up, and houses do not stand inside each other',()=>{
  for(const {id} of quarters)assert.ok(palaceHouses().some(h=>h.quarter===id),id);
  const cells=new Map(),key=(x,z)=>`${Math.floor(x/20)},${Math.floor(z/20)}`;
  let close=0;
  for(const h of palaceHouses()){
    for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)for(const other of cells.get(key(h.x+i*20,h.z+j*20))??[])if(Math.hypot(h.x-other.x,h.z-other.z)<Math.min(h.width,h.depth,other.width,other.depth)*.8)close++;
    const k=key(h.x,h.z);cells.set(k,[...cells.get(k)??[],h]);
  }
  assert.equal(close,0);
});

test('a bombardment aimed at the city falls among houses',()=>{
  for(const {id,x,z} of palaceTargets.filter(target=>target.id!=='dome'))assert.ok(palaceHouses().filter(h=>Math.hypot(h.x-x,h.z-z)<100).length>30,id);
});
