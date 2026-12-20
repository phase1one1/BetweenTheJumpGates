import {lateralMotion} from '../../packages/sim/maneuver-motion.mjs';

export function relativeMotionReadout(pilot,target,[vx,vy,vz]){
  const speed=Math.hypot(vx,vy,vz);
  if(!Number.isFinite(speed))return 'Measuring motion…';
  const [side,up]=lateralMotion(vx,vy,vz,pilot.yaw,pilot.pitch,pilot.roll??0);
  const ahead=(vx*Math.sin(pilot.yaw)+vz*Math.cos(pilot.yaw))*Math.cos(pilot.pitch)+vy*Math.sin(pilot.pitch);
  let course='Stationary';
  if(speed>=.5){
    const strongest=Math.max(Math.abs(side),Math.abs(up),Math.abs(ahead));
    if(strongest===Math.abs(side))course=side>0?'Right':'Left';
    else if(strongest===Math.abs(up))course=up>0?'Up':'Down';
    else course=ahead>0?'Forward':'Aft';
  }
  const dx=target.x-pilot.x,dy=target.y-pilot.y,dz=target.z-pilot.z;
  const rangeRate=((vx-pilot.vx)*dx+(vy-pilot.vy)*dy+(vz-pilot.vz)*dz)/(Math.hypot(dx,dy,dz)||1);
  const trend=Math.abs(rangeRate)<1?'Range steady':(rangeRate<0?'Closing ':'Opening ')+Math.round(Math.abs(rangeRate))+' m/s';
  return Math.round(speed)+' m/s · '+course+' · '+trend;
}
