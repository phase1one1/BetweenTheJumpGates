export function manualHelm(input={}){
  return ['thrust','strafe','lift','turn','look','roll','fire','kinetic','interact','brake'].some(key=>Boolean(input[key]));
}

// Split the remaining approach between both ships. Aim the maneuvering jets
// against velocity error, including sideways drift and a banked ship frame.
export function tradeHelm(p,peer){
  const x=peer.x-p.x,y=peer.y-p.y,z=peer.z-p.z;
  const distance=Math.hypot(x,y,z);
  if(distance<=78)return {brake:true};
  const accel=Math.max(1,p.ratedAcceleration || 20);
  const speed=Math.min((distance-72)*.3,Math.sqrt(accel*(distance-72)*.2),p.speedLimit*.28,110);
  const dx=x/distance*speed-p.vx,dy=y/distance*speed-p.vy,dz=z/distance*speed-p.vz;
  const cy=Math.cos(p.yaw),sy=Math.sin(p.yaw),cp=Math.cos(p.pitch),sp=Math.sin(p.pitch);
  const cr=Math.cos(p.roll),sr=Math.sin(p.roll);
  const forward=(dx*sy+dz*cy)*cp+dy*sp,side=(dx*cy-dz*sy)/.55;
  const up=(dy*cp-(dx*sy+dz*cy)*sp)/.55;
  const gain=Math.max(1,accel*.4,Math.abs(forward)/(forward<0?.32:1),Math.hypot(side,up));
  return {thrust:forward/(forward<0?.32:1)/gain,strafe:(side*cr-up*sr)/gain,lift:(side*sr+up*cr)/gain};
}
