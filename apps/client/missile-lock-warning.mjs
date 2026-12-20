// Missile-lock warning (owner 2026-11-27): while an enemy missile is locked on the local pilot, a repeating tone sounds
// and the HUD banner flashes. The beep interval shortens as the nearest locked missile closes. Pure timing logic: the
// audio and the HUD each own one tracker and feed it (state, pilot, seconds).
import {nearestIncomingMissile} from './combat-warning.mjs';

export const lockFarMeters=3000, lockNearMeters=500, lockSlowInterval=.8, lockFastInterval=.15;

export function lockInterval(meters){
  if(!(meters<lockFarMeters))return lockSlowInterval;
  if(meters<=lockNearMeters)return lockFastInterval;
  const t=(meters-lockNearMeters)/(lockFarMeters-lockNearMeters);
  return lockFastInterval+t*(lockSlowInterval-lockFastInterval);
}

export function lockedMissiles(state,pilot){
  if(!pilot || pilot.docked || pilot.jump || pilot.trainingRecoverySeconds)return 0;
  let count=0;
  for(const shot of state?.shots ?? [])if(shot.kind==='missile' && shot.lockId===pilot.id)count++;
  return count;
}

export function createMissileLockWarning(){
  let nextBeep=0,lastBeep=-Infinity,system,seat;
  // Returns {active,count,meters,interval,beep,lit}. beep is true on the frame a tone is due; lit is true for the
  // first half of each interval (capped at .2 s) so the banner pulses with the tone.
  return (state,pilot,at)=>{
    if(system!==state?.systemId || seat!==pilot?.id){system=state?.systemId;seat=pilot?.id;nextBeep=0;lastBeep=-Infinity;}
    const missile=nearestIncomingMissile(state,pilot);
    if(!missile){nextBeep=0;lastBeep=-Infinity;return {active:false,count:0,beep:false,lit:false};}
    const meters=Math.hypot(missile.x-pilot.x,missile.y-pilot.y,missile.z-pilot.z);
    const interval=lockInterval(meters);
    nextBeep=Math.min(nextBeep,lastBeep+interval); // closing in speeds the cadence up at once
    let beep=false;
    if(at>=nextBeep){beep=true;lastBeep=at;nextBeep=at+interval;}
    return {active:true,count:lockedMissiles(state,pilot),meters,interval,beep,lit:at-lastBeep<Math.min(.2,interval/2)};
  };
}

export function lockBannerText(count,meters){
  const range=meters>=1000?(meters/1000).toFixed(1)+' km':Math.round(meters)+' m';
  return 'MISSILE LOCK'+(count>1?' ×'+count:'')+' · '+range;
}
