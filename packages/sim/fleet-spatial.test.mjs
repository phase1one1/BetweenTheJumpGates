import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegion} from './regional.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {hullBound} from './compound-sweep.mjs';
import {sweptContact,sweptNeighbours} from './flight-collisions.mjs';
import {BELT_INNER_RADIUS,SYSTEM_RADIUS,combatAsteroids,nearbyAsteroids,giantAsteroids,giantFragments} from './outer-asteroids.mjs';

test('crossing capital ships and fighters retain every swept pair in resolution order',()=>{
  const hulls=['shadow-vessel','vorlon-transport','white-star','frazi','nial','shadow-fighter'];
  const ships=Array.from({length:100},(_,i)=>({id:String(i),hullId:hulls[i%hulls.length],x:31*i,y:0,z:0}));
  const starts=new Map(ships.map((ship,i)=>[ship.id,{...ship,x:i%5?ship.x:3100-ship.x}]));
  const radii=ships.map(s=>hullBound(shipBoxes(s)));
  const lists=sweptNeighbours(ships,starts,radii);
  let checked=0,hits=0;
  for(const [i,a] of ships.entries()){
    const hit=j=>Number.isFinite(sweptContact(starts.get(a.id),a,starts.get(ships[j].id),ships[j],radii[i]+radii[j]));
    const expected=ships.map((_,j)=>j).filter(j=>j>i&&hit(j));
    assert.deepEqual((lists[i]??[]).filter(hit),expected);
    checked+=lists[i]?.length??0;
    hits+=expected.length;
  }
  assert.ok(hits>0 && checked<ships.length*(ships.length-1)/2);
});

test('combat cells match exact ordered contacts at belt, time and cell boundaries',()=>{
  const world=createRegion().get('coriana');
  world.traffic=Array.from({length:49},()=>({}));
  for(const x of [BELT_INNER_RADIUS-1,BELT_INNER_RADIUS,5200,9999,10000,17199,17201,SYSTEM_RADIUS,SYSTEM_RADIUS+50]){
    for(const tick of [0,239,240,241,0]){
      for(const range of [30,250,251,1400,1500]){
        const point={x,y:tick%2?399:401,z:0};
        assert.deepEqual(combatAsteroids(world,point,range,tick),nearbyAsteroids(world,point,range,tick));
      }
    }
  }
});

test('giant fractures immediately expose fragments under an already populated cell',()=>{
  const world=createRegion().get('coriana');
  world.traffic=Array.from({length:49},()=>({}));
  const [giant]=giantAsteroids(world);
  const [piece]=giantFragments(giant);
  const query=()=>combatAsteroids(world,piece,20);
  assert.ok(query().some(rock=>rock.id===giant.id));
  world.mining={fractures:{[giant.id]:{integrity:0}}};
  assert.ok(query().some(rock=>rock.id===piece.id));
  assert.deepEqual(query(),nearbyAsteroids(world,piece,20));
  assert.deepEqual(combatAsteroids(world,piece,20,world.tick,true),nearbyAsteroids(world,piece,20,world.tick,true));
});
