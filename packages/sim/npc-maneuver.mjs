import npcTactics from '../../content/systems/npc-tactics.json' with {type:'json'};
import {BREAK_OFF_HULL_FRACTION} from './npc-engagement.mjs';

// How a crew flies (spec 17.3 "Flight styles"). The strafing loop (npc-strafe.mjs) is the same for every fighter; a style from
// content/systems/npc-tactics.json shapes it: how near it presses, how wide it extends, whether it charges head-on, drags a pursuer past
// a wingman, flies as a pack, slips aside when hit and when it runs. The style comes from `craft.flightStyle` (a mission spawn or any other
// spawner may set it), else from the ship's faction. The hull's speed, acceleration and turn limits hold for all of it.
const {styles,factionStyles,evasion}=npcTactics;
const missileRules=evasion.missile;

export const unit=(x,y,z)=>{const l=Math.hypot(x,y,z)||1;return [x/l,y/l,z/l];};
/** A stable 0 to 1 value from a text: crews decide from their id and a count, so a world replays the same way. */
export const hash=text=>{let h=2166136261;for(const c of String(text))h=Math.imul(h^c.charCodeAt(0),16777619);return (h>>>0)/4294967296;};
const own=(table,key)=>key!==undefined&&Object.hasOwn(table,key)?table[key]:undefined;

export function flightStyle(craft){
  return own(styles,craft.flightStyle) ?? styles[own(factionStyles,craft.fleetFaction ?? craft.faction) ?? (craft.legalRole==='pirate'?factionStyles.outlaw:'steady')];
}
/** The hull share below which the ship runs: its own order, else its style's, else the common rule. */
export const fleeFraction=craft=>craft.fleeAt ?? flightStyle(craft).flee ?? BREAK_OFF_HULL_FRACTION;

const facing=ship=>{const c=Math.cos(ship.pitch ?? 0);return [Math.sin(ship.yaw ?? 0)*c,Math.sin(ship.pitch ?? 0),Math.cos(ship.yaw ?? 0)*c];};
/** Whether `target` has its nose within the cone (cosine) of the ship. `los` points from the ship to the target. */
function noseOn(target,los,cosine){
  if(!Number.isFinite(target.yaw))return false;
  const nose=facing(target);
  return -(nose[0]*los[0]+nose[1]*los[1]+nose[2]*los[2])>=cosine;
}
/** A frontal charge: the style presses one and the target is pointing its nose back at the ship. */
export const charging=(style,target,los)=>Boolean(style.headOn)&&noseOn(target,los,style.headOn.cosine);

const roll=(craft,what,count)=>hash(craft.id+':'+what+':'+count);
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

/**
 * The style's decisions at the moment a pass ends, made once per pass. `mates` returns the other living ships fighting the same target.
 * Returns {spread, heading?, reach?}: how far to extend, and for a drag the committed heading past the chosen wingman and how far to hold it.
 */
export function breakPlan(craft,target,style,los,pass,speed,mates){
  const near=style.pack||style.drag&&target.account?mates?.() ?? []:[];
  let spread=style.spread;
  if(style.pack)spread*=near.some(mate=>gap(craft,mate)<=style.pack.range)?style.pack.together:style.pack.alone;
  if(!style.drag||!target.account||roll(craft,'drag',pass)>=style.drag.chance)return {spread};
  let best=null;
  for(const mate of near){
    const range=gap(craft,mate);
    if(range<style.drag.minimum||range>style.drag.maximum||best&&range>=best.range)continue;
    // Where the wingman will be when this ship gets there (a few seconds at most).
    const lead=Math.min(3,range/Math.max(1,speed)),x=mate.x+(mate.vx??0)*lead-craft.x,y=mate.y+(mate.vy??0)*lead-craft.y,z=mate.z+(mate.vz??0)*lead-craft.z;
    const h=unit(x,y,z);
    if(h[0]*los[0]+h[1]*los[1]+h[2]*los[2]>.3)continue;// never back through the pursuer
    best={range,heading:h};
  }
  return best?{spread,heading:best.heading,reach:best.range+style.drag.past}:{spread};
}

/**
 * The pilot's missile that will reach the ship first: {id, seconds, direction}, or null. Only missiles a pilot locked on this ship count, and only
 * inside the crew's watch time.
 */
export function missileThreat(world,craft){
  if(!missileRules)return null;
  let threat=null;
  for(const shot of world.shots??[]){
    if(shot.kind!=='missile'||shot.lockId!==craft.id||shot.interceptHealth<=0||!world.pilots.has(shot.ownerId))continue;
    const x=craft.x-shot.x,y=craft.y-shot.y,z=craft.z-shot.z,range=Math.hypot(x,y,z)||1,d=shot.direction;
    const closing=((d.x*shot.speed-(craft.vx??0))*x+(d.y*shot.speed-(craft.vy??0))*y+(d.z*shot.speed-(craft.vz??0))*z)/range;
    const seconds=closing>1?range/closing:Infinity;
    if(seconds<=missileRules.watch&&(!threat||seconds<threat.seconds))threat={id:shot.id,seconds,direction:d};
  }
  return threat;
}

/**
 * Break across a missile's path, once per missile. The crew picks its moment when it first sees the missile: the best moment give or take the tier's
 * spread, so a green crew often goes too early or too late. A crew that is resting from its last move has nothing left for it: a pilot who makes it
 * dodge the guns, or who fires a second missile after the first, hits.
 */
function missileBreak(craft,style,e,threat){
  if(e.missile!==threat.id){
    const tier=own(missileRules.tiers,craft.captainTier) ?? missileRules.tiers.standard;
    e.missile=threat.id;e.count++;
    const reacts=roll(craft,'missile',e.count)<Math.min(1,tier.chance*style.evade);
    e.breakAt=reacts?Math.max(.15,missileRules.best+(roll(craft,'moment',e.count)*2-1)*tier.spread):0;
  }
  if(!(e.breakAt>0)||threat.seconds>e.breakAt)return;
  e.breakAt=0;
  if(e.rest>0||e.slip>0)return;
  // Across the missile's path, on the side the ship already drifts to.
  const d=threat.direction,flat=Math.hypot(d.x,d.z),rise=roll(craft,'rise',e.count)*.8-.4;
  let across=flat>1e-6?[d.z/flat,0,-d.x/flat]:[1,0,0];
  const drift=across[0]*(craft.vx??0)+across[2]*(craft.vz??0);
  if(Math.abs(drift)>1?drift<0:roll(craft,'side',e.count)<.5)across=across.map(value=>-value);
  e.way=unit(across[0],rise,across[2]);
  e.react=0;e.slip=missileRules.breakSeconds;
  e.rest=(own(evasion.tiers,craft.captainTier) ?? evasion.tiers.standard).rest;
}

/**
 * Break when hit: one short sideways slip after a pilot's hit (`craft.stung`, combat-strike.mjs), or after the pilot being fought has held
 * the nose on the ship, then a rest. Fire from other NPCs never sets it off: allied wings would miss more and lose battles a pilot joins. The tier sets how often it reacts, how soon and how long it rests. Returns the sideways direction while the slip lasts, else null.
 * With a `threat` (missileThreat) it may break across that missile's path instead. `closing`: still outside weapon range, where only a missile is dodged.
 * `craft.evade` is plain saved data: seconds of rest, held aim, reaction and slip left, the number of chances taken, the last missile seen, when to
 * break from it and the way of that break.
 */
export function slipStep(craft,target,style,los,range,dt,{threat=null,closing=false}={}){
  const hit=craft.stung===true;
  if(hit)delete craft.stung;
  if(!(style.evade>0)){if(craft.evade)delete craft.evade;return null;}
  if(closing&&!threat&&!(craft.evade?.slip>0))return null;
  const e=craft.evade ??= {rest:0,aimed:0,react:0,slip:0,count:0};
  if(threat)missileBreak(craft,style,e,threat);
  if(e.slip>0){
    e.slip=Math.max(0,e.slip-dt);
    if(e.way){const way=e.way;if(!e.slip)delete e.way;return way;}
    // Sideways to the ship's own path, mostly level, always to the side the crew committed to.
    const h=unit(craft.vx||los[0],craft.vy||0,craft.vz||los[2]),flat=Math.hypot(h[0],h[2]);
    const side=roll(craft,'side',e.count)<.5?-1:1,rise=roll(craft,'rise',e.count)*.8-.4;
    const across=flat>1e-6?[h[2]/flat*side,0,-h[0]/flat*side]:[side,0,0];
    return unit(across[0]-h[0]*h[1]*rise,flat*rise,across[2]-h[2]*h[1]*rise);
  }
  const tier=own(evasion.tiers,craft.captainTier) ?? evasion.tiers.standard;
  if(e.react>0){
    e.react-=dt;
    if(e.react<=0){e.react=0;e.slip=evasion.slipSeconds;e.rest=tier.rest;}
    return null;
  }
  if(e.rest>0){e.rest=Math.max(0,e.rest-dt);e.aimed=0;return null;}
  if(closing)return null;
  const aimed=Boolean(target.account)&&range<=evasion.aimRange&&noseOn(target,los,evasion.aimCosine);
  e.aimed=aimed?e.aimed+dt:0;
  if(!hit&&e.aimed<evasion.aimSeconds)return null;
  e.count++;e.aimed=0;
  if(roll(craft,'evade',e.count)<tier.chance*style.evade)e.react=tier.reaction;
  else e.rest=tier.rest;// it froze: the next chance comes after the same rest
  return null;
}
