import loadouts from '../../content/systems/npc-loadouts.json' with {type:'json'};
import {weapons} from './flight-content.mjs';
import {fleetWeapons} from './fleet-roster.mjs';
import {npcWeaponCost} from './npc-energy.mjs';
import {captainTiers} from './npc-captains.mjs';
import {hullOffset} from './capital-hulls.mjs';

// NPC weapon groups (plan loadouts-npc-combat-kiss-20261128, section 2). A hull's main gun is its implied first forward
// group (unchanged, flight-combat.mjs trainingResponse). Hulls listed in content/systems/npc-loadouts.json carry extra groups:
//   forward  a cone ahead (forwardCos)
//   turret   all round
//   pd       all-round point defence that shoots incoming missiles
// Each group has its own cooldown, ammunition and range; all groups draw on the ship's one capacitor.
export const groupArcs=Object.freeze({forwardCos:Math.cos(30*Math.PI/180)});

/** The part of a capital ship that carries a group (capital-parts.mjs): guided groups are launchers, turret and point-defence groups are turrets, forward guns belong to the hull. */
export const groupPart=group=>group.weapon.primitive==='guided_projectile'?'launchers':group.arc==='forward'?null:'turrets';

const cache=new Map();
function resolveGroup(entry,multiplier,hullId){
  const base={...(fleetWeapons[entry.weapon] ?? weapons[entry.weapon]),id:entry.weapon};
  if(!base.primitive)throw new Error('npc-loadouts: unknown weapon '+entry.weapon);
  const weapon={...base};
  for(const key of ['damage','range','fullRange','cooldown','energyCost'])if(entry[key]!==undefined)weapon[key]=entry[key];
  if(entry.range!==undefined && entry.fullRange===undefined)weapon.fullRange=Math.min(base.fullRange ?? 0,weapon.range*.5);
  if(entry.arc!=='pd')weapon.damage*=multiplier;
  if(entry.energyCost===undefined && Object.hasOwn(fleetWeapons,entry.weapon))weapon.energyCost=npcWeaponCost(entry.weapon,weapon);
  return Object.freeze({id:entry.id,arc:entry.arc,weapon,ammo:entry.ammo ?? null,fallback:entry.fallback===true,
    mounts:entry.mounts.map((offset,i)=>({id:entry.id+'-'+(i+1),offset:hullOffset(hullId,offset)}))});
}

/** The extra weapon groups of a hull at a crew tier's damage multiplier (empty for most hulls). */
export function npcGroupsFor(hullId,multiplier=1){
  const entries=loadouts[hullId];
  if(!entries)return [];
  const key=hullId+'|'+multiplier;
  if(!cache.has(key))cache.set(key,Object.freeze(entries.map(entry=>resolveGroup(entry,multiplier,hullId))));
  return cache.get(key);
}
export const trafficGroups=craft=>craft.hireGroups??npcGroupsFor(craft.hullId,captainTiers[craft.captainTier]?.weaponDamage ?? 1);

/** Per-craft group state (cooldown, ammunition), created lazily so old saves and single-gun ships need nothing. Ticks once per world tick. */
export function groupStates(world,craft,groups,dt){
  if(!Array.isArray(craft.npcGroups) || craft.npcGroups.length!==groups.length)
    craft.npcGroups=groups.map((group,i)=>({cooldown:.5+.4*i,ammo:group.ammo}));
  if(craft.npcGroupTick!==world.tick){
    // Cooldowns run in simulated time: a ship that was not asked for its groups for a while (nothing in range) has still been cooling down.
    const elapsed=Number.isFinite(craft.npcGroupTick) ? Math.max(1,world.tick-craft.npcGroupTick) : 1;
    craft.npcGroupTick=world.tick;
    for(const state of craft.npcGroups)state.cooldown=Math.max(0,state.cooldown-dt*elapsed);
  }
  return craft.npcGroups;
}
