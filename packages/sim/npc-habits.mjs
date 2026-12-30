import npcTactics from '../../content/systems/npc-tactics.json' with {type:'json'};
import {eliteShieldRecoveryFactor} from './elite-weapon-runtime.mjs';
import {hash,unit} from './npc-maneuver.mjs';

// Habits (spec 17.3 "Habits"): one thing a good crew does that a pilot can learn and beat. Which hulls and crew tiers have which habit is data
// (content/systems/npc-tactics.json "habits"); taking a row out switches that habit off. A move under way is always finished or ended here, so
// a ship never keeps its guns off after the fight has changed. A habit shows only while the ship fights a pilot.
//   fallBack  a frigate whose shield is nearly gone backs away; left alone for a moment it cuts its guns and restarts the shield. Stay on it.
//   dash      a frigate with a pilot in its face runs past at full power in a straight line. It can't turn until the run is over.
//   feint     a champion fighter turns back early on every third pass.
// `craft.habit` is plain saved data: seconds of the present move and of the rest after it, how many moves so far, and the way of a dash.
const rows=Object.values(npcTactics.habits ?? {});

/** The habit of a ship: the first row naming its hull and tier; a row without hulls is for ships that fly attack runs (`strafes`). */
export function habitOf(craft,strafes=false){
  if(craft.championKey)return null;// the two named prize champions have their own (prize-champions.mjs)
  return rows.find(row=>row.tiers.includes(craft.captainTier)&&(row.hulls?row.hulls.includes(craft.hullId):strafes)) ?? null;
}

/** How long the next leg out is for a crew that feints, as a share of its usual length. */
export const feintReach=(row,pass)=>row?.kind==='feint'&&pass%row.every===0?row.short:1;

/** The emergency shield restart: guns off (the firing step skips the ship), then part of the shield comes back. Any hit trips it (combat-strike.mjs). */
export function beginShieldRestart(ship,seconds){
  ship.shieldReserveSpent=true;
  ship.shieldRestartRemaining=seconds;
  ship.combatReadout='Shield relay restarting \u00b7 guns offline \u00b7 hit to interrupt';
}
export function stepShieldRestart(ship,dt,restore=.5){
  if(!(ship.shieldRestartRemaining>0))return;
  ship.shieldRestartRemaining=Math.max(0,ship.shieldRestartRemaining-dt);
  if(ship.shieldRestartRemaining===0){
    ship.shield=Math.min(ship.maxShield,ship.shield+ship.maxShield*restore*eliteShieldRecoveryFactor(ship));
    ship.combatReadout='Shield relay restored \u00b7 reserve spent';
  }
}

/** Every tick, for every ship: a restart under way runs out whatever the ship is doing, and one with nobody left to fight forgets its move. */
export function tendHabits(ships,dt){
  for(const ship of ships){
    if(!ship.habit)continue;
    if(!ship.aggressor&&!ship.npcTarget)endHabit(ship);
    else stepShieldRestart(ship,dt,habitOf(ship)?.restore);
  }
}

/** The fight is over: a half-done move is forgotten. */
export function endHabit(ship){
  if(!ship.habit)return;
  delete ship.habit;delete ship.shieldRestartRemaining;delete ship.combatReadout;
}

/**
 * One tick of a frigate's habit against the pilot it fights. `los` is the unit direction to the pilot. Returns what the mover should do:
 * {back:true} back away at full power, {way:[x,y,z]} run that way at full power, or null for normal flight.
 */
export function habitStep(craft,row,los,range,dt){
  if(row?.kind==='fallBack')return fallBack(craft,row,dt);
  if(row?.kind==='dash')return dash(craft,row,los,range,dt);
  return null;
}

function fallBack(craft,row,dt){
  if(!(craft.maxShield>0))return null;
  if(craft.shieldRestartRemaining>0)return {back:true};// tendHabits runs the clock
  const state=craft.habit ??= {on:0,rest:0,count:0};
  if(craft.shieldReserveSpent){state.on=0;return null;}
  if(!(state.on>0)){
    if(craft.shield>craft.maxShield*row.shield)return null;
    state.on=row.limit;state.quiet=0;state.pool=craft.shield+craft.armor+craft.hull;state.count++;
    craft.combatReadout='Backing off to restart its shield';
  }
  state.on-=dt;
  // Any damage starts the wait again.
  const pool=craft.shield+craft.armor+craft.hull;
  state.quiet=pool<state.pool?0:state.quiet+dt;state.pool=pool;
  if(state.quiet>=row.quiet)beginShieldRestart(craft,row.restart);
  else if(state.on<=0){craft.shieldReserveSpent=true;delete craft.combatReadout;return null;}// hounded all the way: it turns and fights
  return {back:true};
}

function dash(craft,row,los,range,dt){
  const state=craft.habit ??= {on:0,rest:0,count:0};
  if(state.on>0){
    state.on-=dt;
    if(state.on>0)return {way:state.way};
    state.on=0;state.rest=row.rest;delete state.way;delete craft.combatReadout;
    return null;
  }
  if(state.rest>0){state.rest=Math.max(0,state.rest-dt);return null;}
  if(range>row.inside)return null;
  state.count++;state.on=row.seconds;
  // Past the pilot, not into them: mostly across, on a side of its own choosing.
  const side=hash(craft.id+':dash:'+state.count)<.5?-1:1,flat=Math.hypot(los[0],los[2])||1;
  state.way=unit(los[0]*.35+los[2]/flat*side,.25,los[2]*.35-los[0]/flat*side);
  craft.combatReadout='Running past at full power';
  return {way:state.way};
}
