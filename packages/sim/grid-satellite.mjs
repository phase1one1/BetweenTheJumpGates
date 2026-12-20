// Earth defence-grid platforms (chapter 4.4 `grid`; plan docs/plans/chapters/ch4-civil-war.md, engine item 4).
// The `grid-satellite` hull (fleet-roster.mjs) has no drive. A mission spawns it hostile and it is always anchored: it turns and fires from
// where it stands. Its main gun is a guided missile fired through the one NPC fire path (trainingResponse -> fireTrafficWeapon ->
// launchInheriting), so the missiles are ordinary shots that a pilot's point defence, a ship's guns and the NPC point-defence groups
// (npc-loadouts.json, "grid-satellite") can shoot down. The only thing decided here is WHOM it fires at:
//   1. the ship that damaged it in the last GRUDGE_SECONDS (a pilot, or a friendly mission ship bound to attack the platforms), else
//   2. the nearest of those foes inside GRID_REACH, else nobody (it does not wake to a pilot who has not touched it).
// The grudge lives on the ship (`gridGrudge`, finite numbers only) and is read from the world's impact records, which are the shared
// record of every hit, so a player's shot and a White Star's shot count the same.
import {TICK_HZ} from './tick-rate.mjs';
import {standingDown} from './mission-stance.mjs';

export const GRUDGE_SECONDS=20;
export const GRID_REACH=4000;
const DAMAGING=new Set(['shield','armor','hull']);
export const isGridSatellite=ship=>ship?.hullId==='grid-satellite';
const live=ship=>!!ship&&!ship.destroyed&&!ship.disabled&&ship.hull>0&&Number.isFinite(ship.x);
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

// A wing can be screening its ships from fighters while the grid has orders to engage it.
// Only the declared wing and ships actually ordered against this platform's group qualify.
function attackers(world,ship){
  return world.traffic.filter(other=>other!==ship&&other.missionRun===ship.missionRun&&!other.missionHostile&&live(other)&&!standingDown(other)&&
    (other.missionAttackGroup===ship.missionGroup||ship.missionAttackGroup&&other.missionGroup===ship.missionAttackGroup));
}

// `pilots`: the run's flying pilots in this system (already filtered by the caller). Returns the ship or pilot to fire at, or null.
export function gridTarget(world,ship,pilots){
  const foes=[...pilots.filter(live),...attackers(world,ship)];
  for(const hit of world.impacts??[]){
    if(hit.targetId!==ship.id||hit.ownerId===undefined||hit.ownerId===ship.id||!DAMAGING.has(hit.layer)||!(hit.id>(ship.gridHitSerial??0)))continue;
    ship.gridHitSerial=hit.id;
    if(foes.some(foe=>foe.id===hit.ownerId))ship.gridGrudge={id:hit.ownerId,until:world.tick+GRUDGE_SECONDS*TICK_HZ};
  }
  const grudge=ship.gridGrudge;
  if(grudge&&world.tick>grudge.until)delete ship.gridGrudge;
  const held=ship.gridGrudge&&foes.find(foe=>foe.id===ship.gridGrudge.id);
  if(held)return held;
  return foes.filter(foe=>gap(ship,foe)<=GRID_REACH).sort((a,b)=>gap(ship,a)-gap(ship,b)||String(a.id).localeCompare(String(b.id)))[0]??null;
}
