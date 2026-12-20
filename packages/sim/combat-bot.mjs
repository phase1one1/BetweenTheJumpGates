import {launchFrame} from './flight-combat.mjs';
import {describePilotFit} from './flight-content.mjs';

// A scripted pilot that flies and shoots through the real controls (turn, look, thrust, brake, fire), for tests. It never writes
// to the ship's position, heading or velocity and never touches a target's health: every kill is made by the real combat model.
// It is deliberately plain, not an ace: it turns at the stick's own pace, closes on the nearest hostile, never stops, breaks off
// when it is about to ram and fires when the nose is on the hull.
const clamp=(value,limit=1)=>Math.max(-limit,Math.min(limit,value));
const wrap=value=>Math.atan2(Math.sin(value),Math.cos(value));
export const botAlive=ship=>!!ship&&!ship.destroyed&&ship.hull>0;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

/** Control axes that turn the nose toward a point: {turn,look,angle,distance} (angle in radians between the nose and the point). */
export function steerToward(pilot,point,from=pilot){
  const dx=point.x-from.x,dy=point.y-from.y,dz=point.z-from.z,flat=Math.hypot(dx,dz);
  const yawError=wrap(Math.atan2(dx,dz)-pilot.yaw),pitchError=Math.atan2(dy,flat)-pilot.pitch;
  const nose=[Math.sin(pilot.yaw)*Math.cos(pilot.pitch),Math.sin(pilot.pitch),Math.cos(pilot.yaw)*Math.cos(pilot.pitch)];
  const length=Math.hypot(dx,dy,dz)||1;
  const angle=Math.acos(clamp((nose[0]*dx+nose[1]*dy+nose[2]*dz)/length));
  return {turn:clamp(yawError*8),look:clamp(pitchError*8),angle,distance:length};
}

/**
 * Turns the nose toward a point at no more than the ship's own yaw and pitch limits per second, with none of the stick's ramp-up lag.
 * This is the stand-in for a good human tracker and an upper bound on skill; speed, thrust, fire control and every hit are real.
 */
export function trackNose(pilot,point,dt,from=pilot){
  const dx=point.x-from.x,dy=point.y-from.y,dz=point.z-from.z;
  const yawError=wrap(Math.atan2(dx,dz)-pilot.yaw),pitchError=Math.atan2(dy,Math.hypot(dx,dz))-pilot.pitch;
  const yawStep=(pilot.yawLimit??.9)*dt,pitchStep=(pilot.pitchLimit??.7)*dt;
  pilot.yaw=wrap(pilot.yaw+clamp(yawError,yawStep));
  pilot.pitch=Math.max(-1.4,Math.min(1.4,pilot.pitch+clamp(pitchError,pitchStep)));
}

/**
 * A pilot with a little memory (the break-away after a close pass). `step(pilot,{hostiles,goal,standoff,disableOnly})` returns the
 * input for one tick. `hostiles` are the ships to fight (a disabled ship stays in the list only when it still has to be destroyed); when none are left it flies to `goal` (a point) and eases off near it.
 * `catchUp` (m): farther than this from the goal it flies at full throttle, as a player does to reach a ship it escorts. Without it the bot
 * creeps toward every goal at a tenth of its thrust (about 40 m/s), which loses an escorted ship that flies at its hull's own speed.
 */
export const ESCORT_CATCH_UP=1000;
export function createBot({cruise=1,tracking=true}={}){
  let breakUntil=-1,clock=0,breakPoint=null;
  return {step(pilot,{hostiles=[],goal,standoff=300,dt=1/30,hold=0,catchUp=Infinity,soft=()=>false}={}){
    clock+=dt;
    const live=hostiles.filter(botAlive).sort((a,b)=>distance(a,pilot)-distance(b,pilot));
    const target=live[0];
    if(target){
      const offset=describePilotFit(pilot).primary.offset??[0,0,0];
      const muzzle=launchFrame(pilot,offset),aim=steerToward(pilot,target,muzzle);
      if(aim.distance<28&&clock>breakUntil){
        breakUntil=clock+1.6;
        const nose=[Math.sin(pilot.yaw),0,Math.cos(pilot.yaw)];
        breakPoint={x:pilot.x+nose[0]*900,y:pilot.y+(target.y>=pilot.y?-120:120),z:pilot.z+nose[2]*900};
      }
      if(clock<breakUntil){
        const away=steerToward(pilot,breakPoint);
        if(tracking)trackNose(pilot,breakPoint,dt);
        return {turn:tracking?0:away.turn,look:tracking?0:away.look,thrust:cruise,brake:false,fire:aim.angle<.03,target:target.id,range:aim.distance,angle:aim.angle};
      }
      // A target that must be disabled, not destroyed: hold it at long range, where a hit does about half damage and
      // cannot jump the narrow disabled window (hull at or below 10 percent) straight to a kill.
      if(soft(target))standoff=Math.max(standoff,950);
      const tolerance=Math.max(.02,Math.atan2(6,aim.distance));
      // Close in at speed, then slow right down and turn on the spot: a courier turns at the same rate at any speed, so a pilot who
      // keeps flying through a close fight just overshoots.
      const far=aim.distance>standoff*2.2,near=aim.distance<standoff*1.2;
      const thrust=far?(aim.angle<1.1?cruise:.4):near?0:.3;
      if(tracking)trackNose(pilot,target,dt,muzzle);
      return {turn:tracking?0:aim.turn,look:tracking?0:aim.look,thrust,brake:!far&&pilot.speed>60,fire:aim.angle<tolerance&&aim.distance<2400,target:target.id,range:aim.distance,angle:aim.angle};
    }
    if(goal){
      const aim=steerToward(pilot,goal);
      if(aim.distance<hold)return {turn:0,look:0,thrust:0,brake:true,fire:false,range:aim.distance,angle:aim.angle};
      if(tracking)trackNose(pilot,goal,dt);
      return {turn:tracking?0:aim.turn,look:tracking?0:aim.look,thrust:aim.distance>catchUp?(aim.angle<.6?cruise:.25):aim.angle<1.4?clamp(aim.distance/250,.1,cruise):.2,brake:aim.distance<40,fire:false,range:aim.distance};
    }
    return {turn:0,look:0,thrust:0,brake:true,fire:false};
  }};
}
