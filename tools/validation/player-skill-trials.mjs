import {createWorld,addPilot,setInput,tick} from '../../packages/sim/flight.mjs';
import {describeLoadout} from '../../packages/sim/flight-content.mjs';
import {createSkillController,profiles} from './player-skill.mjs';
// Controlled fixture: scripted moving drone trajectory, production simulation and inputs.
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
const results=[];
for(const [name,profile] of Object.entries(profiles))for(const seed of [11,22,33,44,55,66,77,88]){
 const world=createWorld('new_harbor');addPilot(world,'p','Fixture');const pilot=world.pilots.get('p'),target=world.targets[0],weapon=describeLoadout().primary;
 Object.assign(pilot,{x:0,y:6000,z:0});Object.assign(target,{x:-180,y:6000,z:750,vx:20,vy:0,vz:0});world.targets=[target];world.traffic=[];
 const controller=createSkillController(profile,seed),shots=new Set(),hits=new Set(),initial=target.hull,trace=[];let success=null,seq=0;
 for(let i=0;i<900;i++){
  const now=i*1000/30;if(!target.disabled){target.x=-180+20*now/1000;target.vx=20;}
  const bearing=Math.atan2(target.x-pilot.x,target.z-pilot.z),wantFire=Math.abs(wrap(bearing-pilot.yaw))<.12&&target.hull>target.maxHull*.1;
  const r=controller.step(now,{pilot:{x:pilot.x,y:pilot.y,z:pilot.z,vx:pilot.vx,vy:pilot.vy,vz:pilot.vz,yaw:pilot.yaw,pitch:pilot.pitch},target:{id:target.id,x:target.x,y:target.y,z:target.z,vx:target.vx,vy:target.vy,vz:target.vz,hull:target.hull},weapon,wantFire});
  const turn=r.ready?Math.max(-1,Math.min(1,wrap(r.yaw-pilot.yaw)*4)):0,look=r.ready?Math.max(-1,Math.min(1,(r.pitch-pilot.pitch)*4)):0;
  if(process.env.B5_SKILL_TRACE==='1'&&r.updated)trace.push({now,observedAt:r.observedAt,observation:r.observation,command:{turn,look,fire:r.fire}});
  setInput(world,'p',{seq:++seq,turn,look,fire:r.fire===true});tick(world,1/30);
  for(const s of world.shots)if(s.ownerId==='p')shots.add(s.id);
  for(const h of world.impacts)if(h.targetId===target.id)hits.add(h.id);
  if(target.disabled){success=now/1000;break;}
  if(target.hull<=0)break;
 }
 results.push({profile:name,seed,config:profile,shots:shots.size,hits:hits.size,seconds:success??30,disabled:!!target.disabled,hull:target.hull,shield:target.shield,armor:target.armor,damage:initial-target.hull,pilotHull:pilot.hull,pilotDisabled:!!pilot.disabled,ammo:pilot.ammo,...(trace.length?{trace}:{})});
}
console.log(JSON.stringify({fixture:'scripted crossing target; no outcome or health injection',results},null,2));
