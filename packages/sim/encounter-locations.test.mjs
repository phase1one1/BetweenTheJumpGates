import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld} from './flight.mjs';
import {planetBody} from './planet-flight.mjs';
import {encounterSites,resolveEncounterSite} from './encounter-locations.mjs';
import {systemProfiles} from './galaxy-sortie.mjs';
import {SYSTEM_RADIUS} from './outer-asteroids.mjs';

const site=(world,id)=>encounterSites(world).find(s=>s.id===id);
test('real systems expose stable named sites and resolve local formation points deterministically',()=>{
  for(const id of ['epsilon','riftwatch','narn','zagros']){
    const world=createWorld(id),record=site(world,'lane-shoulder');
    assert.ok(record,id);
    const options={world,seed:'one',offsets:{lead:[0,0,0],wing:[80,0,0]},routes:[['lead','wing']]};
    const result=resolveEncounterSite(record,options);
    assert.deepEqual(result,resolveEncounterSite(record,options));
    assert.ok(Math.abs(Math.hypot(...result.points.wing.map((v,i)=>v-result.points.lead[i]))-80)<1e-7);
  }
});
test('each flight system with a gate has a reachable site behind its physical planet',()=>{
  for(const id of Object.keys(systemProfiles)){
    const world=createWorld(id);
    if(!world.gate)continue;
    const result=resolveEncounterSite(site(world,'planet-far-side'),{world});
    const center=[planetBody.x,planetBody.y,planetBody.z],g=[world.gate.x,world.gate.y,world.gate.z];
    const fromGate=center.map((v,i)=>v-g[i]),fromCenter=result.position.map((v,i)=>v-center[i]);
    assert.ok(fromGate.reduce((n,v,i)=>n+v*fromCenter[i],0)>0,id);
    assert.ok(Math.hypot(...fromCenter)>planetBody.radius+planetBody.clearance,id);
  }
  const world=createWorld('epsilon');
  assert.throws(()=>resolveEncounterSite(site(world,'planet-far-side'),{world,offsets:{exposed:[-planetBody.radius*3,0,0]}}),/not sheltered/);
});
test('point anchors honor yaw and reject unsafe formation and route geometry',()=>{
  const world=createWorld('epsilon'),base=site(world,'lane-shoulder');
  const safe=resolveEncounterSite(base,{world});
  const point={...base,anchor:{type:'point',position:safe.position,yaw:0}};
  const result=resolveEncounterSite(point,{world,offsets:{one:[0,0,0],two:[30,0,0]}});
  assert.deepEqual(result.points.two.map((v,i)=>Math.round(v-result.position[i])),[30,0,0]);
  assert.throws(()=>resolveEncounterSite({...point,anchor:{type:'point',position:[SYSTEM_RADIUS,0,0]}},{world}),/boundary/);
  assert.throws(()=>resolveEncounterSite({...point,anchor:{type:'point',position:[planetBody.x,planetBody.y,planetBody.z]}},{world}),/planet/);
  assert.throws(()=>resolveEncounterSite(point,{world,offsets:{bad:[NaN,0,0]}}),/offset/);
  assert.throws(()=>resolveEncounterSite(point,{world,routes:[['missing','other']]}),/route/);
  const outside=planetBody.radius+1100;
  const aroundPlanet={...point,anchor:{type:'point',position:[planetBody.x-outside,planetBody.y,planetBody.z],yaw:0}};
  assert.throws(()=>resolveEncounterSite(aroundPlanet,{world,offsets:{a:[0,0,0],b:[2*outside,0,0]},routes:[['a','b']]}),/planet/);
});
