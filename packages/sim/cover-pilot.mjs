import {trackNose} from './combat-bot.mjs';
import {coverOf,coverPoint} from './mission-cover.mjs';
import {testMissionPredicate} from './mission-predicates.mjs';
import {towOf} from './ward-tow.mjs';

// The ship a run under cover still has to hide against: null once its `until` holds (or it has no cover), when the pilot makes for `position`.
export const shelterShip=(region,run,objective,pilot,world)=>objective.cover&&objective.until&&!testMissionPredicate(objective.until,region.missionGraph,run)?
  coverOf(region,run,objective.cover,pilot,world)?.ship??null:null;
// Sweeps that place the pilot instead of flying: where a smuggle run that ends in open space wants it now, as `place` options.
export function openEndPosition(region,run,objective,pilot){
  const ship=shelterShip(region,run,objective,pilot,region.get(objective.systemId));
  if(!ship)return objective.position??[pilot.x,pilot.y,pilot.z];// a run that ends under cover has no other place to be
  const point=coverPoint(ship,objective.cover);return [point.x,point.y,point.z];
}

// A scripted pilot for tests and the storyboard: flies in under a moving ship (mission-cover.mjs) and keeps station there, with the real
// controls only (nose, throttle, brake). It comes in low, the way the briefing says, so it never crosses the hull on the way.
const NEAR=260,DIVE=120;
export function flyUnderCover(pilot,ship,cover,dt){
  const berth=coverPoint(ship,cover),flat=Math.hypot(berth.x-pilot.x,berth.z-pilot.z),v={x:ship.vx??0,y:ship.vy??0,z:ship.vz??0};
  // Outside the hull's shadow: aim lower than the berth, and climb into it from below.
  if(cover.below&&flat>NEAR)berth.y-=DIVE;
  const gap={x:berth.x-pilot.x,y:berth.y-pilot.y,z:berth.z-pilot.z},far=Math.hypot(gap.x,gap.y,gap.z),pull=Math.min(.4,(pilot.speedLimit??200)/Math.max(1,far));
  const want={x:v.x+gap.x*pull,y:v.y+gap.y*pull,z:v.z+gap.z*pull},speed=Math.hypot(want.x,want.y,want.z);
  if(speed>1)trackNose(pilot,{x:pilot.x+want.x*10,y:pilot.y+want.y*10,z:pilot.z+want.z*10},dt);
  const nose=[Math.sin(pilot.yaw)*Math.cos(pilot.pitch),Math.sin(pilot.pitch),Math.cos(pilot.yaw)*Math.cos(pilot.pitch)];
  const aligned=speed>1?(nose[0]*want.x+nose[1]*want.y+nose[2]*want.z)/speed:0,error=speed-(pilot.speed??0);
  return {turn:0,look:0,thrust:aligned>.7&&error>1?Math.min(1,.15+error/60):0,brake:error<-4,fire:false};
}

// A big ship turns its guns on whoever hits it from inside 1.5 km (mission-scenarios.mjs CAPITAL_PROVOKE_RANGE). A pilot who can't take that marks it from
// farther out and leaves the shooting to the fleet. `ships`: the big ships that can be marked; `previous`: the one it was marking. Null: nothing to mark.
const MARK_NEAR=1700,MARK_FAR=2300;
export function markFromRange(pilot,ships,previous,dt){
  const gap=ship=>Math.hypot(ship.x-pilot.x,ship.y-pilot.y,ship.z-pilot.z),near=ships.reduce((best,ship)=>best&&gap(best)<=gap(ship)?best:ship,null);
  if(!near)return null;
  const ship=ships.find(item=>item.id===previous)??near,close=gap(near)<MARK_NEAR,far=gap(ship)>MARK_FAR;
  trackNose(pilot,close?{x:2*pilot.x-near.x,y:2*pilot.y-near.y,z:2*pilot.z-near.z}:ship,dt);
  return {turn:0,look:0,thrust:close||far?1:0,brake:!close&&!far,fire:false,target:ship.id,pdTarget:'traffic:'+ship.id};
}

const clamp=value=>Math.max(-1,Math.min(1,value));
// Flies to a marker and stays with it, as a player who parks does: turn to it, never faster than the ship can stop, and match its own speed.
export function park(pilot,goal,drift=0){
  const x=goal.x-pilot.x,y=goal.y-pilot.y,z=goal.z-pilot.z,turn=Math.atan2(x,z)-pilot.yaw,yaw=Math.atan2(Math.sin(turn),Math.cos(turn)),pitch=Math.atan2(y,Math.hypot(x,z))-pilot.pitch;
  const cs=Math.cos(pilot.roll||0),sn=Math.sin(pilot.roll||0),far=Math.max(0,Math.hypot(x,y,z)-70),speed=Math.hypot(pilot.vx,pilot.vy??0,pilot.vz);
  if(!far)return {brake:true};
  const wanted=Math.min(260,Math.sqrt(2*20*far)*.7)+drift,off=Math.hypot(yaw,pitch);
  return {turn:clamp(yaw*2.6*cs-pitch*3*sn),look:clamp(pitch*3*cs+yaw*2.6*sn),thrust:off<.35&&speed<wanted?1:0,brake:speed>wanted+8||off>.6&&speed>12};
}
// Where a pilot flies beside a ship on a tow (ward-tow.mjs), and how fast she goes: well inside the line and above her, clear of her hull on any course.
const ABOVE=150;
export const towStation=ship=>towOf(ship)?{x:ship.x,y:ship.y+ABOVE,z:ship.z,drift:Math.hypot(ship.vx??0,ship.vy??0,ship.vz??0)}:null;
// Inside PARK_RANGE of a place to stay (a scan, a standoff, a ship on a tow) the pilot slows in time to stop there, as a player does.
export const PARK_RANGE=1500;
// The scripted pilots fly formation with a goal that moves (`drift`) once nothing is left to fight. Null: fly on as before.
export const formUp=(pilot,goal,hostiles)=>!hostiles.length&&goal?.drift!==undefined&&Math.hypot(goal.x-pilot.x,goal.y-pilot.y,goal.z-pilot.z)<PARK_RANGE?park(pilot,goal,goal.drift):null;
