// Shrouded hull (chapter 5 engine item C1, plan docs/plans/chapters/ch5-season5.md): Shadow-tech lock resistance.
// A mission spawn ship entry may carry `shrouded:true`. While it is masked (shrouded and not designated):
//   * no NPC picks it as a target (mission support, navy help, NPC pursuit), and a missile lock skips it (player-fire.mjs findLock);
//   * every hit passes through it: applyHit (combat-strike.mjs) returns 'shroud' with no layer change, no ward strain, no damage log or kill
//     credit. This is not the `invulnerable` flag: it ends the moment a pilot's designation unmasks the ship;
//   * the snapshot row (flight-traffic.mjs trafficSnapshot) says `shrouded:1`, with no name, status or weapon. The client draws it as an
//     "Unresolved contact" with no hull bar and passes the same flag to the ship view (`ship.shrouded`) so a model material can fade.
// Unmasking: only target designation (target-designation.mjs) unmasks it, with a lock of `lockSeconds x shroudLock` (node designation field
// `shroudLock`, default 1.5, 1 to 5). The ship is unmasked while `designatedSeconds>0`, so the existing hold (`holdSeconds`) is the only
// timer: no run or ship state is added, and the saved `designatedSeconds` is already finite and capped by the designation validator. A lock
// from any co-op pilot sets that ship state, so it unmasks for everyone. When the hold lapses it is masked again.
// The effect `{type:'unmask',group}` ends the shroud for good, for a story that shows the ship whether or not a pilot found it.
// Fleet pull: on a node with a `battle` field, an unmasked shrouded ship of a battle enemy group joins the threats of every friendly mission
// ship in its system whose group is a battle ally and that already fights (has an attackGroup or defendGroup); it is preferred because it is
// designated (mission-scenarios.mjs). Nothing changes for ships that are not shrouded.
// A leaf module: it must not import fleet-battle.mjs, which imports shroudLockProblem from here.
const battleSpec=run=>run?.definitionSnapshot?.nodes?.[run.node]?.battle??null;

export const SHROUD_LOCK_DEFAULT=1.5;
export const SHROUD_LOCK_MIN=1;
export const SHROUD_LOCK_MAX=5;
export const SHROUD_LABEL='Unresolved contact';

// Masked: shrouded and not currently designated.
export const shroudMasked=ship=>!!ship&&ship.shrouded===true&&!(ship.designatedSeconds>0);
// The lock factor for a ship (1 for anything but a masked shrouded ship: a ship already unmasked is refreshed at the normal rate).
export const shroudLockFactor=(ship,spec)=>shroudMasked(ship)?(spec?.shroudLock??SHROUD_LOCK_DEFAULT):1;
// Result of a hit on a masked ship, or undefined when the hit lands.
export const shroudHit=target=>shroudMasked(target)?'shroud':undefined;
// Problem text for a designation's `shroudLock`, or null.
export const shroudLockProblem=value=>value===undefined||Number.isFinite(value)&&value>=SHROUD_LOCK_MIN&&value<=SHROUD_LOCK_MAX?null:'designation shroudLock must be '+SHROUD_LOCK_MIN+'–'+SHROUD_LOCK_MAX;

// The fields of a snapshot row for a masked ship: the viewer gets no name and no condition.
export function shroudRow(craft,row){
  if(!shroudMasked(craft))return row;
  return {...row,name:SHROUD_LABEL,status:'Unresolved',shrouded:1,armed:false,weaponName:undefined,motivation:undefined,hullScars:undefined,battleDamage:undefined,aggressor:null};
}

// The scanner offers a masked ship to the pilot, so the checklist names it: "Optional: uncover the unresolved contact", ticked once a pilot has
// (`shroudSeen` on the ship, set by the first mark). Null when no such ship is there, or when the step's own objective is about it already
// (`named`, the groups its objectives act on).
export function shroudTask(run,world,named){
  // A step whose own side goal is to resolve that contact says it already.
  const node=run?.definitionSnapshot?.nodes?.[run.node],goal=node?.optional?.objective.until?.eventFired,told=goal&&node.events?.find(event=>event.id===goal)?.trigger;
  const groups=node?.designation?.groups?.filter(group=>!named.has(group)&&!(told?.kind==='designated'&&told.group===group)&&run.groups?.[group]?.systemId===world?.systemId);
  const ship=groups?.length&&world.traffic.find(item=>item.shrouded&&item.missionRun===run.id&&groups.includes(item.missionGroup)&&!item.destroyed&&!item.disabled&&!item.missionDeparted&&!item.inTransit&&item.hull>0);
  return ship?{id:ship.id,done:!!ship.shroudSeen||!shroudMasked(ship)}:null;
}

// Unmasked shrouded enemies that a friendly battle ally should turn on (see the header). `ship` is the friendly mission ship.
export function shroudPull(run,world,ship){
  const spec=battleSpec(run);
  if(!spec||!spec.allies.includes(ship.missionGroup)||run.stage!=='active')return [];
  const found=[];
  for(const group of spec.enemies){
    const record=run.groups?.[group];
    if(!record||record.systemId!==world.systemId)continue;
    for(const id of record.ids){
      const target=world.traffic.find(item=>item.id===id);
      if(target&&target.shrouded===true&&target.designatedSeconds>0&&!target.destroyed&&!target.disabled&&target.hull>0)found.push(target);
    }
  }
  return found;
}
