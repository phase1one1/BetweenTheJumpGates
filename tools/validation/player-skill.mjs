import {projectileLead} from '../../apps/client/projectile-lead.mjs';
import {launchFrame} from '../../packages/sim/flight-combat.mjs';

// Deliberately uncalibrated stress profiles, not predictions of human skill.
export const profiles=Object.freeze({
  stress:Object.freeze({interval:200,delay:250,acquire:650,tracking:1,correlation:.88,innovation:.018,errorLimit:.08,lead:.75,release:220}),
  intermediate:Object.freeze({interval:150,delay:185,acquire:475,tracking:1.4,correlation:.87,innovation:.013,errorLimit:.06,lead:.825,release:170}),
  approximate:Object.freeze({interval:100,delay:120,acquire:300,tracking:1.8,correlation:.85,innovation:.008,errorLimit:.04,lead:.9,release:120}),
  reference:Object.freeze({interval:50,delay:0,acquire:0,tracking:20,correlation:0,innovation:0,errorLimit:0,lead:1,release:0})
});
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function random(seed){let s=seed>>>0;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
export function createSkillController(profile,seed){
 if(!profile || !Number.isInteger(seed) || !['interval','delay','acquire','tracking','correlation','innovation','errorLimit','lead','release'].every(k=>Number.isFinite(profile[k])) || profile.interval<=0 || profile.delay<0 || profile.acquire<0 || profile.tracking<0 || profile.correlation<0 || profile.correlation>1 || profile.innovation<0 || profile.errorLimit<0 || profile.lead<0 || profile.lead>1 || profile.release<0)throw Error('invalid skill profile or seed');
 const p={...profile},rand=random(seed),history=[];let next=-Infinity,id=null,seen=0,yaw=null,pitch=null,ready=false,ey=0,ep=0,fire=false,stopAt=null,last=-Infinity;
 return {step(now,observation){
  if(!Number.isFinite(now)||now<last)throw Error('time must be finite and monotonic');last=now;
  if(now<next)return {ready,yaw,pitch,fire,error:[ey,ep],updated:false};
  if(!observation?.pilot || !observation.weapon || !['x','y','z','vx','vy','vz','yaw','pitch'].every(k=>Number.isFinite(observation.pilot[k])) || (observation.target && (!observation.target.id || !['x','y','z','vx','vy','vz'].every(k=>Number.isFinite(observation.target[k])))))throw Error('invalid observation');
  next=now+p.interval;
  history.push({time:now,observation:structuredClone(observation)});
  while(history.length>1&&history[1].time<=now-p.delay)history.shift();
  const entry=history[0];if(entry.time>now-p.delay)return {ready:false,yaw,pitch,fire:false,error:[ey,ep],updated:false};
  const {pilot,target,weapon,wantFire}=entry.observation;
  if(!target){id=null;yaw=null;ready=false;fire=false;stopAt=null;return {ready:false,fire:false,updated:true};}
  if(target.id!==id){id=target.id;seen=now;yaw=pilot.yaw;pitch=pilot.pitch;ready=false;fire=false;stopAt=null;}
  if(now-seen<p.acquire)return {ready:false,yaw,pitch,fire:false,error:[ey,ep],updated:true};
  const muzzle=launchFrame(pilot,weapon.offset??[0,0,0]);
  const lead=projectileLead(muzzle,pilot,target,[target.vx,target.vy,target.vz],weapon);
  const x=target.x+(lead?lead.x-target.x:0)*p.lead-muzzle.x;
  const y=target.y+(lead?lead.y-target.y:0)*p.lead-muzzle.y;
  const z=target.z+(lead?lead.z-target.z:0)*p.lead-muzzle.z;
  ey=clamp(p.correlation*ey+(rand()*2-1)*p.innovation,-p.errorLimit,p.errorLimit);
  ep=clamp(p.correlation*ep+(rand()*2-1)*p.innovation,-p.errorLimit,p.errorLimit);
  const desiredYaw=Math.atan2(x,z)+ey,desiredPitch=Math.atan2(y,Math.hypot(x,z))+ep,limit=p.tracking*p.interval/1000;
  yaw=wrap(yaw+clamp(wrap(desiredYaw-yaw),-limit,limit));pitch=clamp(pitch+clamp(desiredPitch-pitch,-limit,limit),-Math.PI/2,Math.PI/2);
  if(wantFire){fire=true;stopAt=null;}else if(fire){stopAt??=now;if(now-stopAt>=p.release){fire=false;stopAt=null;}}
  ready=true;
  return {ready,yaw,pitch,fire,error:[ey,ep],updated:true,observedAt:entry.time,observation:entry.observation};
 }};
}
