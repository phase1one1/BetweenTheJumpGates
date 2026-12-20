import assert from 'node:assert/strict';
import test from 'node:test';
import {createWorld,snapshot} from '../../packages/sim/flight.mjs';
import {asteroidBatches,nearbyAsteroids} from '../../packages/sim/outer-asteroids.mjs';
import {asteroidHorizon,asteroidNearRange,createDistantAsteroidSampler} from './distant-asteroids.mjs';

const center={x:0,y:0,z:0};
const rim={x:12000,y:4000,z:-12000};
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const frame=(systemId,tick)=>({systemId,...snapshot(createWorld(systemId)),tick});

function baseline(state,pilot) {
  const shells=[[],[]];
  for(const rock of nearbyAsteroids(state,pilot,asteroidHorizon)) {
    const range=dist(pilot,rock);
    if(range<asteroidNearRange-180 || state.mining?.fractures?.[rock.id]?.integrity===0)continue;
    shells[Number(range>6500)].push({rock,prominence:rock.radius/range});
  }
  return shells.flatMap(shell=>shell.sort((a,b)=>b.prominence-a.prominence).slice(0,144).map(row=>row.rock));
}

function finish(sampler,state,pilot) {
  for(let frame=0;frame<1000;frame++) {
    sampler.frame();
    const sample=sampler.sync(state,pilot);
    if(sample)return sample;
  }
  assert.fail('asteroid sample did not finish');
}

test('batched queries preserve authoritative rock order, poses and giant fragments in real systems',()=>{
  for(const [systemId,pilot,tick,beltTickOffset] of [
    ['epsilon',rim,1420,0],['epsilon',center,251,4100],['sol',{x:0,y:-17800,z:700},80,4100],
    ['meridian_spur',{x:-14000,y:1200,z:3000},250,90000000]
  ]) {
    const state={...frame(systemId,tick),beltTickOffset};
    const intact=nearbyAsteroids(state,pilot,asteroidHorizon);
    const giant=intact.find(rock=>rock.giant && dist(rock,pilot)<asteroidHorizon-rock.radius);
    if(giant)state.mining={fractures:{[giant.id]:{integrity:0}}};
    const authoritative=nearbyAsteroids(state,pilot,asteroidHorizon);
    if(giant)assert.ok(authoritative.some(rock=>rock.fragmentOf===giant.id));
    assert.deepEqual(Array.from(asteroidBatches(state,pilot,asteroidHorizon)).flat(),authoritative);
  }
});

test('rolling samples select the same two full shells and keep a finished sample until its replacement completes',()=>{
  const state=frame('epsilon',251),sampler=createDistantAsteroidSampler();
  const old=baseline(state,rim);
  assert.equal(old.length,288);
  state.mining={fractures:{[old[0].id]:{integrity:0}}};
  assert.equal(sampler.sync(state,rim),undefined);
  assert.deepEqual(finish(sampler,state,rim).rocks,baseline(state,rim));
  const newer={...state,tick:state.tick+45};
  const previous=sampler.sync(newer,rim);
  assert.equal(previous.tick,state.tick);
  let result=previous;
  for(let i=0;i<1000 && result===previous;i++) {
    sampler.frame();
    result=sampler.sync(newer,rim);
  }
  assert.equal(result.tick,newer.tick);
  assert.deepEqual(result.rocks,baseline(newer,rim));
});

test('docking, hyperspace, system changes, jumps and rewinds cancel stale samples',()=>{
  const start=frame('epsilon',400);
  for(const [state,pilot,resume,position] of [
    [start,undefined,{...start,tick:465},rim],
    [{...start,hyper:true},rim,{...start,tick:465},rim],
    [{...start,combatSpace:true},rim,{...start,tick:465},rim],
    [frame('sol',465),rim,frame('sol',465),rim],
    [{...start,tick:465},center,{...start,tick:465},center],
    [{...start,tick:200,beltTickOffset:275},rim,{...start,tick:200,beltTickOffset:275},rim]
  ]) {
    const sampler=createDistantAsteroidSampler();
    sampler.sync(start,rim);
    finish(sampler,start,rim);
    sampler.sync({...start,tick:445},rim);
    sampler.frame();
    assert.equal(sampler.sync(state,pilot),undefined);
    sampler.sync(resume,position);
    assert.deepEqual(finish(sampler,resume,position).rocks,baseline(resume,position));
  }
});
