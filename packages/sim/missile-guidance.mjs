// Missile flight curve and guidance (split from flight-combat.mjs, code moved unchanged).
import {length,between,dot,unit} from './combat-math.mjs';
// Guided rounds: full damage to maximum range; the cost of range is manoeuvrability instead.
// Over the flight (fraction of range travelled) a missile speeds up linearly to
// missileFlight.endSpeed x its launch speed and its turn rate falls linearly to
// missileFlight.endTurn x the weapon turnRate. Lifetime follows range, not time.
export const missileFlight={endSpeed:1.35,endTurn:.55};
export function missileFlightFraction(shot){return shot.range>0 ? Math.max(0,Math.min(1,shot.traveled/shot.range)) : 0;}
export function missileSpeedAt(launchSpeed,fraction){return launchSpeed*(1+(missileFlight.endSpeed-1)*fraction);}
export function missileTurnAt(turnRate,fraction){return turnRate*(1+(missileFlight.endTurn-1)*fraction);}

// Shared guided-missile prediction: estimate velocity with a lag, then lead only up to the existing turn envelope.
// Confidence in that estimate falls as observed transverse velocity diverges from it. A held course gets stronger
// prediction; a reversal or late break temporarily falls back toward the original lead. No per-hull tuning is used.
export const missileGuidance={leadGain:.18,steadyGain:.82,steadyError:45,leadMaxSeconds:3,trackSeconds:1.2};
function trackVelocity(shot,target,dt){
  const v={x:target.vx||0,y:target.vy||0,z:target.vz||0},seconds=missileGuidance.trackSeconds;
  if(!shot.trackVelocity || !(seconds>0) || !(dt>0)){shot.trackVelocity=v;return v;}
  const alpha=1-Math.exp(-dt/seconds),est=shot.trackVelocity;
  // Follow acceleration along the tracked heading promptly, while changes across it retain tracking lag.
  const speed=length(est),error={x:v.x-est.x,y:v.y-est.y,z:v.z-est.z};
  const parallel=speed>0 && dot(v,est)>0 ? dot(error,est)/(speed*speed) : 0;
  est.x+=error.x*alpha+est.x*parallel*(1-alpha);
  est.y+=error.y*alpha+est.y*parallel*(1-alpha);
  est.z+=error.z*alpha+est.z*parallel*(1-alpha);
  return est;
}
export function missileAimPoint(shot,target,dt=0){
  const {x:vx,y:vy,z:vz}=trackVelocity(shot,target,dt);
  const delta=between(shot,target),axis=unit(delta);
  const ex=(target.vx||0)-vx,ey=(target.vy||0)-vy,ez=(target.vz||0)-vz;
  const alongAxis=ex*axis.x+ey*axis.y+ez*axis.z;
  const lateralError=Math.hypot(ex-alongAxis*axis.x,ey-alongAxis*axis.y,ez-alongAxis*axis.z);
  const gain=missileGuidance.leadGain+missileGuidance.steadyGain*Math.max(0,1-lateralError/missileGuidance.steadyError);
  if(!(gain>0) || (!vx && !vy && !vz))return target;
  const speed=Math.max(1,shot.speed);
  const velocity={x:vx,y:vy,z:vz};
  const a=dot(velocity,velocity)-speed*speed,b=2*dot(delta,velocity),c=dot(delta,delta);
  const discriminant=b*b-4*a*c;
  let intercept=Infinity;
  if(Math.abs(a)>1e-8 && discriminant>=0){
    const root=Math.sqrt(discriminant),first=(-b-root)/(2*a),second=(-b+root)/(2*a);
    if(first>0)intercept=first;
    if(second>0)intercept=Math.min(intercept,second);
  }else if(Math.abs(a)<=1e-8 && Math.abs(b)>1e-8){
    const linear=-c/b;if(linear>0)intercept=linear;
  }
  const remaining=shot.range===undefined ? Infinity : Math.max(0,shot.range-(shot.traveled??0))/speed;
  const seconds=Math.min(missileGuidance.leadMaxSeconds,remaining,Number.isFinite(intercept) ? intercept : length(delta)/speed);
  return {x:target.x+vx*seconds*gain,y:target.y+vy*seconds*gain,z:target.z+vz*seconds*gain};
}

export function guide(shot,target,weapon,dt) {
  const aim=shot.kind==='missile' ? missileAimPoint(shot,target,dt) : target;
  const desired=unit(between(shot,aim));
  const cosine=Math.max(-1,Math.min(1,dot(shot.direction,desired)));
  const turnRate=shot.kind==='missile' ? missileTurnAt(weapon.turnRate,missileFlightFraction(shot)) : weapon.turnRate;
  const angle=Math.acos(cosine), next=Math.min(angle,turnRate*dt);
  if (angle<=next) shot.direction=desired;
  else {
    // Bounded geometric turn in the game's three-dimensional coordinate frame.
    let tangent={x:desired.x-cosine*shot.direction.x,y:desired.y-cosine*shot.direction.y,z:desired.z-cosine*shot.direction.z};
    if (length(tangent)<1e-8) tangent=Math.abs(shot.direction.y)<0.9 ?
      {x:-shot.direction.z,y:0,z:shot.direction.x} : {x:0,y:-shot.direction.z,z:shot.direction.y};
    tangent=unit(tangent);
    const c=Math.cos(next),s=Math.sin(next);
    shot.direction={x:shot.direction.x*c+tangent.x*s,y:shot.direction.y*c+tangent.y*s,z:shot.direction.z*c+tangent.z*s};
  }
  shot.yaw=Math.atan2(shot.direction.x,shot.direction.z);shot.pitch=Math.asin(Math.max(-1,Math.min(1,shot.direction.y)));
}
