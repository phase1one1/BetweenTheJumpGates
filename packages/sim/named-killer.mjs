// A mission ship may be killable only by one named killer (spawn flag `killableBy`, e.g. 'station'). Everyone else, players, NPCs, collisions and
// blasts, meets the same immunity a canon (invulnerable) ship has, so impacts read as deflected. A killer's shots carry an owner id that
// starts with `<killableBy>:` (the station batteries use `station:<portId>:<battery>`).
export const NAMED_KILLERS=Object.freeze(['station']);
export const killerId=(kind,portId,batteryId)=>kind+':'+portId+':'+batteryId;
export const killableByOther=(ship,attackerId)=>!!ship.killableBy&&!String(attackerId??'').startsWith(ship.killableBy+':');
export const immuneTo=(ship,attackerId)=>!!ship.invulnerable||killableByOther(ship,attackerId);
// An open boarding channel (state 'boarding') shields its hull from every source, so a wingmate's fire or a blast cannot destroy the prize
// (and get it pruned) while a partner's team is aboard. Outside the channel a disabled prize takes fire as before (destroy objectives, a pilot
// who decides not to board). The failed-roll scuttle sets hull 0 directly, so it never passes through here.
export const boardingGuard=ship=>!!ship.boardable&&!!ship.disabled&&!ship.account&&ship.hull>0&&ship.boardingState==='boarding';
// Spawn flag `friendGuard`: a ward that the pilot's side cannot hurt. Shots from a player or from a non-hostile mission ship (the wing, the station) pass as deflected,
// so fire aimed at the fighters on its stern never wears the ward down. Hostile ships still hurt it.
export const friendlyFire=(ship,world,attackerId)=>{
  if(!ship.friendGuard&&!ship.sectorGuard)return false;
  if(!world||attackerId===undefined)return ship.sectorGuard===true;
  const pilot=world.pilots?.has(attackerId),shooter=world.traffic?.find(craft=>craft.id===attackerId);
  const allied=shooter?.missionEntity===true&&shooter.missionHostile===false;
  // Assigned fire keeps simultaneous fleet actions in their own lanes. Combining the guards reserves a target for scripted resolution.
  if(ship.sectorGuard&&!pilot&&!(allied&&shooter.missionRun===ship.missionRun&&shooter.missionAttackGroup===ship.missionGroup))return true;
  return !!ship.friendGuard&&!!(pilot||allied);
};
