const coastSeconds=6;
const timeLeft=new WeakMap();
const axes=['x','y','z'];

// Disabled ships can still receive collision impulses. Scale the current velocity
// against the remaining time so a contact changes the drift without reinstating a course.
// A reloaded ship uses its saved velocity and a fresh braking interval.
export function stepDisabledCoast(ship,dt){
  if(!ship.disabled||ship.destroyed||!(ship.hull>0)||ship.hp===0||ship.docked||ship.jump||ship.inTransit||
     ship.crippled||ship.trainingRecoverySeconds||ship.kind==='salvage'||ship.boardingState==='wreck'){
    timeLeft.delete(ship);
    return;
  }
  const remaining=timeLeft.get(ship)??coastSeconds;
  const step=Math.min(dt,remaining);
  const next=remaining-step>1e-9?remaining-step:0;
  const keep=next/remaining;
  const integratedTime=step*(1+keep)/2;
  for(const axis of axes){
    const key='v'+axis,velocity=Number.isFinite(ship[key])?ship[key]:0;
    ship[axis]+=velocity*integratedTime;
    ship[key]=next>0?velocity*keep:0;
  }
  ship.speed=Math.hypot(ship.vx,ship.vy,ship.vz);
  if(next>0&&ship.speed>0)timeLeft.set(ship,next);
  else timeLeft.delete(ship);
}
