import {shipSpeedScale} from './ship-speed.mjs';
import {steerVelocity,slewFacing} from './npc-performance.mjs';
import {fleetVelocity} from './fleet-clearance.mjs';
import {breakPlan,charging,hash,unit} from './npc-maneuver.mjs';
import npcTactics from '../../content/systems/npc-tactics.json' with {type:'json'};

// NPC dogfighting (owner decision 2026-11-28, spec 7.3). Every fighter-class hostile (the "strafe" tactical profile: Starfury, Frazi,
// Sentri, Nial, corsair) flies the same loop against its target, whether it is a mission hostile, a contract attacker, a raider, a fleet
// member or a duel opponent:
//   in    lead the crossing component of the target's motion down to RUN_END metres;
//   away  break off to one side and extend (a turn-limited arc, so the break is a real curve) until the range reaches the standoff;
//   then it turns back in, and each pass swaps the side and the standoff (STANDOFF_MIN..STANDOFF_MAX), so it never settles into a ring.
// The standoff also grows with the ship's speed (passSeconds of flight), so a fast hull still makes a long, readable pass at a ward, a
// freighter or a pilot alike (owner 2026-12-05).
// A flight style (npc-maneuver.mjs) shapes the loop per faction or captain; without one it is flown as described here.
// Capital ships and other profiles keep their own movement. One place, no per-mission numbers.
export const STRAFE={runEnd:230,standoffMin:400,standoffMax:600,turnRate:1.7,speed:60,passSeconds:3.5};

export const isFighterClass=craft=>Boolean(npcTactics.profiles[npcTactics.hulls[craft.hullId]]?.strafe);

// Cut across a crossing ship's path. Keep the lead short so a fast turn is
// recoverable and a head-on pass never reverses the approach.
function approachHeading(target,los,range,speed){
  const x=target.vx??0,y=target.vy??0,z=target.vz??0;
  if(!(speed>0)||(!x&&!y&&!z))return los;
  const radial=x*los[0]+y*los[1]+z*los[2];
  const ax=x-radial*los[0],ay=y-radial*los[1],az=z-radial*los[2];
  const lead=Math.min(1.5/range,1/speed,.8/Math.max(1,Math.hypot(ax,ay,az)));
  return unit(los[0]+lead*ax,los[1]+lead*ay,los[2]+lead*az);
}

// Rotate in the plane of the two headings. Opposite headings have no
// unique plane, so pick a stable side (also for a vertical reversal).
function turnHeading(h,goal,step,side){
  const dot=Math.max(-1,Math.min(1,h[0]*goal[0]+h[1]*goal[1]+h[2]*goal[2]));
  if(Math.acos(dot)<=step)return goal;
  let x=goal[0]-dot*h[0],y=goal[1]-dot*h[1],z=goal[2]-dot*h[2];
  if(Math.hypot(x,y,z)<1e-6){
    if(Math.abs(h[1])<.99){x=-h[2]*side;y=0;z=h[0]*side;}
    else{x=h[1]*side;y=-h[0]*side;z=0;}
  }
  const c=Math.cos(step),k=Math.sin(step)/Math.hypot(x,y,z);
  return [h[0]*c+x*k,h[1]*c+y*k,h[2]*c+z*k];
}

/**
 * Move `craft` one tick of its strafing loop against `target` (anything with x,y,z). Sets position, velocity, yaw and pitch, and returns
 * the phase ('in' or 'away'). The state lives on `craft.strafe` and is plain data.
 */
// options.speed is the speed asked for, options.turnRate the nose limit (rad/s) and options.accel the ship's acceleration (m/s2): the ship passes
// them from its hull (npc-performance.mjs), so a fighter and a capital fly the same loop at their own pace. Without them the old STRAFE figures apply.
// options.style is the flight style, options.mates returns the ships fighting beside it, options.slip is the direction of an evasive slip under way.
// options.reach scales the length of the next leg out for a pass number (a pair's bait runs longer, a champion's feint turns back early).
export function strafeStep(craft,target,dt,{speed=STRAFE.speed*shipSpeedScale,turnRate=STRAFE.turnRate,accel,maxSpeed,weave=1,world,face=true,style,mates,slip,reach}={}){
  const dx=target.x-craft.x,dy=target.y-craft.y,dz=target.z-craft.z,range=Math.max(1,Math.hypot(dx,dy,dz)),los=[dx/range,dy/range,dz/range];
  let s=craft.strafe;
  // The break-off distance grows with the ship's own speed (passSeconds of flight), so a fast hull still makes a long, readable pass
  // instead of a tight 10-second loop round its target (owner 2026-12-05, 1.2 Mind War ward raiders).
  const standoffFor=fraction=>STRAFE.standoffMin+fraction*(STRAFE.standoffMax-STRAFE.standoffMin)+(Number.isFinite(speed)?Math.max(0,speed):0)*STRAFE.passSeconds;
  if(!s){
    const seed=hash(craft.id);
    s=craft.strafe={phase:'in',passes:0,side:craft.wingSide ?? (seed<.5?-1:1),standoff:standoffFor(seed)};
  }
  const charge=style&&s.phase==='in'&&charging(style,target,los);
  // A target that sits still inside the ship's turning circle can't be reached: after half a turn there the run counts as flown.
  if(style&&s.phase==='in'&&range<=1.5*speed/Math.max(.1,turnRate))s.run=(s.run??0)+dt;
  if(s.phase==='in'&&(range<=(charge?style.headOn.breakRange:style?.breakRange??STRAFE.runEnd)||s.run>Math.PI/Math.max(.1,turnRate)+1)){
    delete s.run;
    s.phase='away';s.passes++;s.side=-s.side;
    s.standoff=standoffFor(hash(craft.id+':'+s.passes));
    // Commit to the exit heading through the turn. Recomputing it from
    // the rotating line of sight makes a crew spiral around the target.
    const flat=Math.hypot(dx,dz),side=s.side*Math.max(0,Math.min(1,weave));
    const acrossX=flat?-dz/flat:1,acrossZ=flat?dx/flat:0;
    s.h=unit(-los[0]*.55+acrossX*side*.85,-los[1]*.55+.3*side,-los[2]*.55+acrossZ*side*.85);
    if(style){
      const plan=breakPlan(craft,target,style,los,s.passes,speed,mates);
      s.standoff*=plan.spread*(reach?.(s.passes) ?? 1);
      // A pursuer who keeps pace never lets the range open: after this long the crew turns on them, or breaks the other way.
      s.out=s.standoff/Math.max(1,speed)+2;
      // A drag lasts until the ship is past its wingman, however close the pursuer stays.
      if(plan.heading){s.h=plan.heading;s.drag=plan.reach/Math.max(1,speed);}
    }
  }else if(s.phase==='away'){
    if(s.drag>0){s.drag-=dt;if(s.drag<=0){delete s.drag;s.phase='in';}}
    else if(range>=s.standoff||s.out!==undefined&&(s.out-=dt)<=0)s.phase='in';
  }
  if(s.phase==='in'){
    s.h=approachHeading(target,los,range,speed);
    // The run is aimed to pass beside the target, on the side of the next break: a style that keeps its distance passes wide.
    if(style?.beside){const flat=Math.hypot(dx,dz)||1,k=-s.side*Math.min(.6,style.beside/range);s.h=unit(s.h[0]-dz/flat*k,s.h[1],s.h[2]+dx/flat*k);}
  }
  const v=Math.hypot(craft.vx??0,craft.vy??0,craft.vz??0);
  const h=v>1?turnHeading([craft.vx/v,craft.vy/v,craft.vz/v],s.h,turnRate*dt,s.side):s.h;
  // A slip keeps the way the ship has and adds all the side thrust its drive gives; the limits below still hold.
  const push=slip?(accel??0)*dt:0;
  const desired=slip?{x:(craft.vx??0)+slip[0]*push,y:(craft.vy??0)+slip[1]*push,z:(craft.vz??0)+slip[2]*push}:{x:h[0]*speed,y:h[1]*speed,z:h[2]*speed};
  const limits={accel:accel??Number.MAX_VALUE,speedLimit:maxSpeed??speed,yaw:turnRate,pitch:turnRate};
  // Use the actual velocity even on the first tick back from a formation.
  steerVelocity(craft,world?fleetVelocity(world,craft,desired):desired,dt,limits);
  if(face)slewFacing(craft,h[0],h[1],h[2],dt,limits);
  return s.phase;
}
