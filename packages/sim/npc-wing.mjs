// NPC wing roles (owner decision 2026-11-29, spec "NPC combat"). A hostile group of WING_MIN or more ships that is fighting a pilot stops
// being N copies of one loop. One general rule, assigned fresh every tick from the living ships (nothing is saved but the plain fields below):
//   anchor  the strongest ship (the flagship). It holds a longer stand-off (wingStandoff) and lets the others do the closing.
//   press   the other ship nearest the pilot. It presses the attack with the normal engagement rules.
//   flank   every remaining ship. It takes the side opposite the previous flanker (wingSide = +1 or -1), so circling ships come around from
//           both sides and fighters start their strafing runs from opposite sides.
// The movers read wingSide and wingStandoff (flight-traffic.mjs moveAlertTraffic, npc-strafe.mjs strafeStep); absent fields mean "no role".
export const WING_MIN=3;
export const ANCHOR_STANDOFF=1.25;   // the flagship keeps this x its normal stand-off distance

const fullHealth=ship=>(ship.maxHull ?? ship.hull ?? 0)+(ship.maxArmor ?? ship.armor ?? 0)+(ship.maxShield ?? ship.shield ?? 0);
const alive=ship=>ship && !ship.destroyed && !ship.disabled && ship.hull>0;

// Group alert (owner decision 2026-12-19): hostile ships that fly as a group fight as a group. When one of them sees a pilot, or is hit by one
// at any range, every ship of the group answers. Nothing here knows what kind of group it is: the caller passes the ships that belong together
// (a mission spawn group, a fleet wave, the guards of one site, one frontier encounter) and the senses that kind of group already had.
//   hitBy(ship)  pilots who just hit it. A ship the pilot has already destroyed or disabled still warns its group.
//   sees(ship)   pilots inside its own sight, asked of fighting ships only.
// Returns {hit,contacts}: the pilots who hit the group, and all the pilots it knows about (hit first), in the order of the ships.
export function groupAlert(ships,{hitBy,sees}){
  const hit=new Set(),seen=new Set();
  for(const ship of ships){
    for(const pilot of hitBy?.(ship) ?? [])hit.add(pilot);
    if(alive(ship))for(const pilot of sees?.(ship) ?? [])seen.add(pilot);
  }
  return {hit:[...hit],contacts:[...new Set([...hit,...seen])]};
}

/** Who hit what in the last tick: ship id -> pilots, from the world's impacts. One pass for all the groups of a world. */
export function pilotHits(world){
  const hits=new Map();
  for(const event of world.impacts ?? []){
    const pilot=event.tick>=world.tick-1 && world.pilots.get(event.ownerId);
    if(!pilot)continue;
    const shooters=hits.get(event.targetId);
    if(!shooters)hits.set(event.targetId,[pilot]);
    else if(!shooters.includes(pilot))shooters.push(pilot);
  }
  return hits;
}

// A raider with a ward to attack leaves it for a pilot who actually hit this hull, for `seconds` after the last hit. A third party or an
// unattributed loss never implicates a bystander. `pilots` are the ones it may turn on.
export function provokedPilot(world,ship,pilots,damaged,seconds,dt){
  if(damaged){
    const hit=world.impacts?.findLast(event=>event.targetId===ship.id&&event.tick>=world.tick-1);
    const shooter=hit&&pilots.find(pilot=>pilot.id===hit.ownerId);
    if(shooter)ship.missionProvoked={id:shooter.id,seconds};
  }
  if(!ship.missionProvoked)return;
  ship.missionProvoked.seconds-=dt;
  const target=ship.missionProvoked.seconds>0&&pilots.find(pilot=>pilot.id===ship.missionProvoked.id);
  if(!target)delete ship.missionProvoked;
  return target;
}

function clearRoles(ships){for(const ship of ships){delete ship.wingRole;delete ship.wingSide;delete ship.wingStandoff;}}

/** Give the living ships of one hostile group their roles against `pilots` (flying pilots of the run in this system). Returns the roles by id. */
export function assignWingRoles(ships,pilots){
  const crew=ships.filter(alive);
  if(crew.length<WING_MIN || !pilots.length){clearRoles(ships);return {};}
  const nearestPilot=ship=>Math.min(...pilots.map(pilot=>Math.hypot(pilot.x-ship.x,pilot.y-ship.y,pilot.z-ship.z)));
  const byStrength=[...crew].sort((a,b)=>fullHealth(b)-fullHealth(a) || (a.id<b.id?-1:1));
  const anchor=byStrength[0];
  const rest=crew.filter(ship=>ship!==anchor).sort((a,b)=>nearestPilot(a)-nearestPilot(b) || (a.id<b.id?-1:1));
  const roles={[anchor.id]:'anchor'};
  anchor.wingRole='anchor';anchor.wingStandoff=ANCHOR_STANDOFF;delete anchor.wingSide;
  let side=1;
  rest.forEach((ship,index)=>{
    delete ship.wingStandoff;
    if(index===0){ship.wingRole='press';delete ship.wingSide;}
    else{
      ship.wingRole='flank';
      if(ship.wingSide!==side){ship.wingSide=side;if(ship.strafe)ship.strafe.side=side;}// a fighter already mid-run keeps its pass; the next break goes to its side
      side=-side;
    }
    roles[ship.id]=ship.wingRole;
  });
  return roles;
}
