import {shipSpeedScale} from './ship-speed.mjs';
import {steerVelocity,slewFacing} from './npc-performance.mjs';
import {fleetVelocity} from './fleet-clearance.mjs';
import npcTactics from '../../content/systems/npc-tactics.json' with {type:'json'};

// NPC dogfighting (owner decision 2026-11-28, spec 7.3). Every fighter-class hostile (the "strafe" tactical profile: Starfury, Frazi,
// Sentri, Nial, corsair) flies the same loop against its target, whether it is a mission hostile, a contract attacker, a raider, a fleet
// member or a duel opponent:
//   in    lead the crossing component of the target's motion down to RUN_END metres;
//   away  break off to one side and extend (a turn-limited arc, so the break is a real curve) until the range reaches the standoff;
//   then it turns back in, and each pass swaps the side and the standoff (STANDOFF_MIN..STANDOFF_MAX), so it never settles into a ring.
// The standoff also grows with the ship's speed (passSeconds of flight), so a fast hull still makes a long, readable pass at a ward, a
// freighter or a pilot alike (owner 2026-12-05).
// Capital ships and other profiles keep their own movement. One place, no per-mission numbers.
export const STRAFE={runEnd:230,standoffMin:400,standoffMax:600,turnRate:1.7,speed:60,passSeconds:3.5};

export const isFighterClass=craft=>Boolean(npcTactics.profiles[npcTactics.hulls[craft.hullId]]?.strafe);

const unit=(x,y,z)=>{const l=Math.hypot(x,y,z)||1;return [x/l,y/l,z/l];};
const hash=text=>{let h=2166136261;for(const c of String(text))h=Math.imul(h^c.charCodeAt(0),16777619);return (h>>>0)/4294967296;};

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
export function strafeStep(craft,target,dt,{speed=STRAFE.speed*shipSpeedScale,turnRate=STRAFE.turnRate,accel,maxSpeed,weave=1,world,face=true}={}){
  const dx=target.x-craft.x,dy=target.y-craft.y,dz=target.z-craft.z,range=Math.max(1,Math.hypot(dx,dy,dz)),los=[dx/range,dy/range,dz/range];
  let s=craft.strafe;
  // The break-off distance grows with the ship's own speed (passSeconds of flight), so a fast hull still makes a long, readable pass
  // instead of a tight 10-second loop round its target (owner 2026-12-05, 1.2 Mind War ward raiders).
  const standoffFor=fraction=>STRAFE.standoffMin+fraction*(STRAFE.standoffMax-STRAFE.standoffMin)+(Number.isFinite(speed)?Math.max(0,speed):0)*STRAFE.passSeconds;
  if(!s){
    const seed=hash(craft.id);
    s=craft.strafe={phase:'in',passes:0,side:craft.wingSide ?? (seed<.5?-1:1),standoff:standoffFor(seed)};
  }
  if(s.phase==='in'&&range<=STRAFE.runEnd){
    s.phase='away';s.passes++;s.side=-s.side;
    s.standoff=standoffFor(hash(craft.id+':'+s.passes));
    // Commit to the exit heading through the turn. Recomputing it from
    // the rotating line of sight makes a crew spiral around the target.
    const flat=Math.hypot(dx,dz),side=s.side*Math.max(0,Math.min(1,weave));
    const acrossX=flat?-dz/flat:1,acrossZ=flat?dx/flat:0;
    s.h=unit(-los[0]*.55+acrossX*side*.85,-los[1]*.55+.3*side,-los[2]*.55+acrossZ*side*.85);
  }else if(s.phase==='away'&&range>=s.standoff)s.phase='in';
  if(s.phase==='in')s.h=approachHeading(target,los,range,speed);
  const v=Math.hypot(craft.vx??0,craft.vy??0,craft.vz??0);
  const h=v>1?turnHeading([craft.vx/v,craft.vy/v,craft.vz/v],s.h,turnRate*dt,s.side):s.h;
  const desired={x:h[0]*speed,y:h[1]*speed,z:h[2]*speed};
  const limits={accel:accel??Number.MAX_VALUE,speedLimit:maxSpeed??speed,yaw:turnRate,pitch:turnRate};
  // Use the actual velocity even on the first tick back from a formation.
  steerVelocity(craft,world?fleetVelocity(world,craft,desired):desired,dt,limits);
  if(face)slewFacing(craft,h[0],h[1],h[2],dt,limits);
  return s.phase;
}
