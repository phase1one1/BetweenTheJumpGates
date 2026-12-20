import {slugTravelLimit} from './accelerator-rating.mjs';

export const leadPrimitives=['projectile','charged_projectile','burst_projectile'];
export const givesLead=weapon=>!!weapon && leadPrimitives.includes(weapon.primitive) && !weapon.pointDefense && !weapon.trackingTurret;

// A gun launches along its bore at muzzle speed, plus its ship's velocity.
// The fuse is a flight time, so the world-space distance it covers includes that inheritance.
export function projectileLead(muzzle,pilot,target,velocity,weapon){
  if(!velocity || !givesLead(weapon))return;
  return interceptPoint(muzzle,pilot,target,velocity,weapon);
}
export function interceptPoint(muzzle,pilot,target,velocity,weapon){
  const dx=target.x-muzzle.x,dy=target.y-muzzle.y,dz=target.z-muzzle.z;
  const [vx,vy,vz]=velocity;
  const rx=vx-pilot.vx,ry=vy-pilot.vy,rz=vz-pilot.vz;
  const a=rx*rx+ry*ry+rz*rz-weapon.speed**2,b=dx*rx+dy*ry+dz*rz,c=dx*dx+dy*dy+dz*dz;
  // Solve a*t² + 2*b*t + c = 0, keeping the first future intercept.
  const discriminant=b*b-a*c;
  if(!(discriminant>=0) || c===0)return;
  const q=-b-(b>=0?1:-1)*Math.sqrt(discriminant);
  const first=q/a,second=c/q;
  const time=Math.min(first>0?first:Infinity,second>0?second:Infinity);
  if(!Number.isFinite(time))return;
  const x=dx+vx*time,y=dy+vy*time,z=dz+vz*time;
  const travel=Math.hypot(x,y,z);
  // Range is a flight time (range / muzzle speed): the round keeps the ship's velocity, so charging reaches further and retreating less.
  if(time>weapon.range/weapon.speed || (weapon.chargeSeconds && travel>slugTravelLimit(muzzle,{x:x/travel,y:y/travel,z:z/travel})))return;
  return {x:target.x+rx*time,y:target.y+ry*time,z:target.z+rz*time,boreDistance:weapon.speed*time};
}
