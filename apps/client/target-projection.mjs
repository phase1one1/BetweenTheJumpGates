// Remote ships are interpolated 100-350 ms in the past so their motion is smooth, but
// the server tests hits against where they are now. flight-motion remote() advances
// every ship to the present (pose.present); a pose without that mark is advanced here.
const MAX_LAG_MS=350;
const MAX_SPEED=600; // m/s; anything faster is a rebase or respawn, not motion

// Returns the original pose when it is already at the present, or when the target
// velocity or lag is unusable, so a missing sample never moves the aim.
export function projectTargetToNow(pose,velocity,lagMs,{projected=false}={}){
  if(!pose || projected || !Array.isArray(velocity) || velocity.length<3)return pose;
  const [vx,vy,vz]=velocity;
  if(![vx,vy,vz,lagMs].every(Number.isFinite) || lagMs<=0)return pose;
  if(Math.hypot(vx,vy,vz)>MAX_SPEED)return pose;
  const seconds=Math.min(MAX_LAG_MS,lagMs)/1000;
  return {...pose,x:pose.x+vx*seconds,y:pose.y+vy*seconds,z:pose.z+vz*seconds};
}

// A drawn pose that flight-motion already advanced to the present (any remote ship, one rule).
export const alreadyProjected=pose=>pose?.present===true;
