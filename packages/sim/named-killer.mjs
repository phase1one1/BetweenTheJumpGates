import {TICK_HZ} from './tick-rate.mjs';
// A mission ship may be killable only by one named killer (spawn flag `killableBy`, e.g. 'station'). Everyone else, players, NPCs, collisions and
// blasts, meets the same immunity a canon (invulnerable) ship has, so impacts read as deflected. A killer's shots carry an owner id that
// starts with `<killableBy>:` (the station batteries use `station:<portId>:<battery>`). 'story' names no gun at all: only a scripted effect
// (`cripple` with `fatal`, `scriptedStrike`) ends such a ship, at its moment, whatever fires at it before.
export const NAMED_KILLERS=Object.freeze(['station','story']);
export const killerId=(kind,portId,batteryId)=>kind+':'+portId+':'+batteryId;
export const killableByOther=(ship,attackerId)=>!!ship.killableBy&&!String(attackerId??'').startsWith(ship.killableBy+':');
export const immuneTo=(ship,attackerId)=>!!ship.invulnerable||killableByOther(ship,attackerId);
// An open boarding channel (state 'boarding') shields its hull from every source, so a wingmate's fire or a blast cannot destroy the prize
// (and get it pruned) while a partner's team is aboard. Outside the channel a disabled prize takes fire as before (destroy objectives, a pilot
// who decides not to board). The failed-roll scuttle sets hull 0 directly, so it never passes through here.
export const boardingGuard=ship=>!!ship.boardable&&!!ship.disabled&&!ship.account&&ship.hull>0&&ship.boardingState==='boarding';
// A mission ship that a disable, board or recover objective names must live (`takeAlive`, set at its spawn). The hit that disables it leaves it at the
// disabling threshold, however hard it was, and the shots already in the air do nothing for three seconds. Fire on it after that and it dies.
export const TAKE_ALIVE_TICKS=3*TICK_HZ;
// Spawn flag `noQuarter`: a ship that shoots to destroy. Whoever did most of the damage to armour and hull decides what the disabling hit does: if that
// was such ships, the target breaks up. An ally with other plans is then a danger to the prize and never does the pilot's work.
export function takeAliveClamp(ship,world,floor,attackerId,removed=0){
  if(!ship.takeAlive||ship.disabled)return;
  if(removed>0&&attackerId!==undefined){
    const side=world?.traffic?.some(craft=>craft.id===attackerId&&craft.noQuarter)?'quarterless':'sparing';
    (ship.aliveDamage??={quarterless:0,sparing:0})[side]+=removed;
  }
  if(ship.hull>floor)return;
  if(ship.aliveDamage?.quarterless>ship.aliveDamage?.sparing){ship.hull=0;return;}
  ship.hull=floor;
  if(Number.isFinite(world?.tick))ship.takeAliveTick=world.tick;
}
export const takeAliveGuard=(ship,world)=>{
  const since=(world?.tick??NaN)-(ship.takeAliveTick??NaN);// a tick clock that starts again after a restart never holds the guard
  return ship.takeAlive===true&&since>=0&&since<TAKE_ALIVE_TICKS;
};
// Spawn flag `markGuard`: the fleet's fire counts only while a pilot's mark is on the target (target-designation.mjs). A fleet can't win the battle alone,
// so the ships that help a mission waste no fire on it until then.
export const pilotsOnly=ship=>ship.markGuard===true&&!(ship.designatedSeconds>0);
// Spawn flag `friendGuard`: a ward that the pilot's side cannot hurt. Shots from a player or from a non-hostile mission ship (the wing, the station) pass as deflected,
// so fire aimed at the fighters on its stern never wears the ward down. Hostile ships still hurt it.
export const friendlyFire=(ship,world,attackerId)=>{
  if(!ship.friendGuard&&!ship.sectorGuard&&!ship.markGuard)return false;
  if(!world||attackerId===undefined)return ship.sectorGuard===true||ship.markGuard===true;
  const pilot=world.pilots?.has(attackerId),shooter=world.traffic?.find(craft=>craft.id===attackerId);
  const allied=shooter?.missionEntity===true&&shooter.missionHostile===false;
  // Assigned fire keeps simultaneous fleet actions in their own lanes. Combining the guards reserves a target for scripted resolution.
  if(ship.sectorGuard&&!pilot&&!(allied&&shooter.missionRun===ship.missionRun&&shooter.missionAttackGroup===ship.missionGroup))return true;
  if(pilotsOnly(ship)&&!pilot)return true;
  return !!ship.friendGuard&&!!(pilot||allied);
};
