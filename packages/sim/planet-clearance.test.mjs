import assert from 'node:assert/strict';
import test from 'node:test';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {hullDistance} from './compound-sweep.mjs';
import {encounterSites,resolveEncounterSite} from './encounter-locations.mjs';
import {advanceFleets,fleetVisitSeconds} from './faction-fleet.mjs';
import {createWorld} from './flight.mjs';
import {followRoute} from './flight-traffic.mjs';
import {systemProfiles} from './galaxy-sortie.mjs';
import {gateEntrance} from './jump-timing.mjs';
import {planetAltitude,planetBody,planetDetour,protectOrbit} from './planet-flight.mjs';
import {createRegion} from './regional.mjs';
import {groundSites} from './ground-districts.mjs';
import {landmarkPoint} from './mission-routes.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {stationBodies} from './station-bodies.mjs';

const xyz=([x,y,z])=>({x,y,z}),hypot=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

test('all orbital hulls, gate rails and version 7 contract coordinates clear the planet',()=>{
  const oldPlanet=[-4500,-1300,4500],oldFarDistance=1900+600;
  // Issued contracts pin their XYZ. Up to 400 m of jitter along each local axis
  // may have been added before a captain saved, independent of frame orientation.
  const jitter=Math.sqrt(3)*400;
  // Coriana was added after those saves and has no port, so no saved contract can point into it.
  const addedAfterV7=new Set(['coriana']);
  for(const id of Object.keys(systemProfiles)){
    const world=createWorld(id);
    for(const body of stationBodies(world)){
      if(world.sites.some(site=>site.id===body.id && site.surface))continue;
      assert.ok(hullDistance(body,planetBody,body.boxes)>planetBody.radius+planetBody.clearance,id+' '+body.id);
    }
    // Saved contracts pinned their points against the gate as it stood then (the planet never moved).
    const gate=gateEntrance(createWorld(id,{legacyGate:true}).gate),delta=oldPlanet.map((v,i)=>v-[gate.x,gate.y,gate.z][i]);
    const savedFarSide=oldPlanet.map((v,i)=>v+delta[i]*oldFarDistance/Math.hypot(...delta));
    if(!addedAfterV7.has(id))assert.ok(planetAltitude(xyz(savedFarSide))>planetBody.clearance+jitter,id+' saved observation');
    for(const site of encounterSites(world).filter(site=>site.anchor!=='planet-far-side')){
      const {position}=resolveEncounterSite(site,{world});
      // A recovery contract can put its ambusher [600,40,150] beyond the base point.
      assert.ok(planetAltitude(xyz(position))>planetBody.clearance+jitter+Math.hypot(600,40,150),id+' '+site.id);
    }
  }
});

test('authored encounters and the full routes between spawn and destination clear the orbit shell',()=>{
  // A landing site is there to be flown over: what a mission puts on its ground, and a marker in the air above it, may be low.
  const pads=Object.entries(groundSites).map(([portId,site])=>landmarkPoint(site.systemId,portId)).map(xyz);
  const overSite=at=>pads.some(pad=>hypot(at,pad)<1200)&&planetAltitude(at)>=0;
  function inspect(record,context){
    if(!record || typeof record!=='object')return;
    for(const key of ['position','destination']){
      if(Array.isArray(record[key]))assert.ok(planetAltitude(xyz(record[key]))>planetBody.clearance||overSite(xyz(record[key])),context+' '+key);
    }
    if(record.position && Array.isArray(record.route?.destination)){
      const a=record.position,ab=record.route.destination.map((v,i)=>v-a[i]);
      const planet=[planetBody.x,planetBody.y,planetBody.z];
      const t=Math.max(0,Math.min(1,ab.reduce((n,v,i)=>n+v*(planet[i]-a[i]),0)/(Math.hypot(...ab)**2||1)));
      // Planets are solid (owner 2026-12-03): route movers fly a line through the globe round it (flyToward avoidPlanet). Such a route
      // passes when the mover has a detour waypoint outside the orbit shell (spawn and destination are still checked above).
      const clear=planetAltitude(xyz(a.map((v,i)=>v+t*ab[i])))>planetBody.clearance;
      const detour=!clear&&planetDetour(xyz(a),xyz(record.route.destination));
      assert.ok(clear||(detour&&planetAltitude(detour)>planetBody.clearance),context+' route');
    }
    // A story shot may look at the ground; nothing flies there.
    for(const [key,value] of Object.entries(record))if(key!=='beat')inspect(value,context);
  }
  for(const mission of missionDefinitions)for(const [node,record] of Object.entries(mission.nodes))inspect(record,mission.id+' '+node);
});

test('a captain can coast around the enlarged limb into scanning range of a far-side contract',()=>{
  const world=createWorld('epsilon'),gate=gateEntrance(world.gate);
  const marker=resolveEncounterSite(encounterSites(world).find(s=>s.anchor==='planet-far-side'),{world}).position;
  const dx=gate.x-planetBody.x,dy=gate.y-planetBody.y,dz=gate.z-planetBody.z;
  const radius=planetBody.radius+planetBody.clearance,scale=radius/Math.hypot(dx,dy,dz);
  const speed=230,tangent=speed/Math.hypot(dx,dz);
  const pilot={x:planetBody.x+scale*dx,y:planetBody.y+scale*dy,z:planetBody.z+scale*dz,
    vx:dz*tangent,vy:0,vz:-dx*tangent,orbitHold:true};
  const dt=1/30,steps=Math.round(Math.PI*radius/(speed*dt));
  for(let i=0;i<steps;i++){
    const before={...pilot};
    pilot.x+=pilot.vx*dt;pilot.y+=pilot.vy*dt;pilot.z+=pilot.vz*dt;
    protectOrbit(pilot,before,dt);
    assert.ok(Math.abs(planetAltitude(pilot)-planetBody.clearance)<1e-6);
  }
  assert.ok(Math.hypot(pilot.x-marker[0],pilot.y-marker[1],pilot.z-marker[2])<1000);
});

test('scheduled traffic clears the surface throughout the approach, flyby and return',()=>{
  const region=createRegion();
  for(const [id,world] of region){
    for(const wave of world.fleetWaves.filter(w=>!w.standing)){
      // Sample each scheduled formation in isolation so fights and gate queues
      // do not mask the geometric route followed by each ship on an ordinary visit.
      world.fleetWaves=[wave];
      for(let s=2;s<fleetVisitSeconds;s+=1){
        wave.seconds=s;
        advanceFleets(world,0,()=>false,(craft,pose,dt,speed)=>{
          followRoute(craft,pose,dt,speed);
          assert.ok(hullDistance(craft,planetBody,shipBoxes(craft))>planetBody.radius+planetBody.clearance,
            id+' '+wave.contractId+' '+craft.hullId+' at '+s+' s');
        });
      }
    }
  }
});
