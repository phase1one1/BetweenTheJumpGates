import {createWorld,addPilot,setInput,tick} from '../../packages/sim/flight.mjs';
import {describeLoadout} from '../../packages/sim/flight-content.mjs';
import {createSkillController,profiles} from './player-skill.mjs';
import assert from 'node:assert/strict';
// Controlled aim-only fixture: script an ordinary training drone's movement, never its health or hits.
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x)),seeds=[11,22,33,44,55,66,77,88],results=[];
for(const [name,profile] of Object.entries(profiles))for(const seed of seeds){
 const world=createWorld();addPilot(world,'p','Fixture');const pilot=world.pilots.get('p'),target=world.targets[0],weapon=describeLoadout().primary;
 Object.assign(pilot,{x:0,y:6000,z:0,yaw:0,pitch:0,vx:0,vy:0,vz:0});
 Object.assign(target,{x:-120,y:6000,z:600,vx:12,vy:0,vz:0});world.targets=[target];world.traffic=[];world.ambientTraffic=[];
 const controller=createSkillController(profile,seed),shots=new Set(),hits=new Set(),trace=[];let seq=0,ended=20,destroyed=false;
 for(let i=0;i<600;i++){
  const now=i*1000/30;Object.assign(target,{x:-120+12*now/1000,y:6000,z:600,vx:12,vy:0,vz:0});
  const bearing=Math.atan2(target.x-pilot.x,target.z-pilot.z),elevation=Math.atan2(target.y-pilot.y,Math.hypot(target.x-pilot.x,target.z-pilot.z));
  const r=controller.step(now,{pilot:{x:pilot.x,y:pilot.y,z:pilot.z,vx:pilot.vx,vy:pilot.vy,vz:pilot.vz,yaw:pilot.yaw,pitch:pilot.pitch,roll:pilot.roll},target:{id:target.id,x:target.x,y:target.y,z:target.z,vx:target.vx,vy:target.vy,vz:target.vz,hull:target.hull},weapon,wantFire:Math.abs(wrap(bearing-pilot.yaw))<.12&&Math.abs(elevation-pilot.pitch)<.12});
  const turn=r.ready?Math.max(-1,Math.min(1,wrap(r.yaw-pilot.yaw)*4)):0,look=r.ready?Math.max(-1,Math.min(1,(r.pitch-pilot.pitch)*4)):0;
  if(process.env.B5_SKILL_TRACE==='1'&&r.updated)trace.push({now,observedAt:r.observedAt,observation:r.observation,command:{turn,look,fire:r.fire}});
  setInput(world,'p',{seq:++seq,turn,look,fire:r.fire===true});tick(world,1/30);
  for(const s of world.shots)if(s.ownerId==='p')shots.add(s.id);
  for(const h of world.impacts)if(h.targetId===target.id)hits.add(h.id);
  if(target.hull<=0){destroyed=true;ended=(i+1)/30;break;}
  if(pilot.hull<=0){ended=(i+1)/30;break;}
 }
 results.push({profile:name,seed,config:profile,shots:shots.size,hits:hits.size,seconds:ended,destroyed,hull:target.hull,shield:target.shield,armor:target.armor,pilotHull:pilot.hull,ammo:pilot.ammo,...(trace.length?{trace}:{})});
}
const reference=results.filter(r=>r.profile==='reference'),stress=results.filter(r=>r.profile==='stress');
assert.ok(reference.every(r=>r.destroyed&&r.hits>=10),'reference must solve the moving-target fixture');
assert.ok(stress.reduce((n,r)=>n+r.hits,0)<reference.reduce((n,r)=>n+r.hits,0),'stress must measurably reduce observed hits');
console.log(JSON.stringify({fixture:'scripted crossing training drone, production tick and controls; no hit or health edits',results},null,2));
