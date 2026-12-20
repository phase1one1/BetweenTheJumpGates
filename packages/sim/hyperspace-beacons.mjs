import content from '../../content/systems/hyperspace.json' with {type:'json'};
import {getFittingOutfit,resolvePilotLoadoutSafe as resolvePilotLoadout} from './flight-content.mjs';
import {bearingOf,beaconRangeOf,laneMetres} from './hyperspace-lane.mjs';
import {startEliteCooldown} from './elite-state.mjs';
import {TICK_HZ} from './tick-rate.mjs';

// Nav beacons (owner 2026-12-04). A pilot with a nav beacon launcher fitted and nav beacon ammunition in reserve launches a beacon
// on the lane. It stays where it was launched until the trip ends, and while the pilot is within its range the ship counts as Clear
// relative to it (nearestReference in hyperspace-lane.mjs). Beacons belong to the pilot (their slot in the wing); wingmates see them.
// They live on the instance only: a trip is never saved, so neither are its beacons.
export const beaconRules=content.beacons;
export const beaconAmmoId=beaconRules.ammoId;
export const maxBeaconsCarried=beaconRules.max;
const farpost={max:5,rangeM:14500,cooldownSeconds:3};
export const beaconProfile=outfitId=>outfitId==='navBeaconLauncher_e'?farpost:beaconRules;

// What the pilot's ship carries: whether a launcher is fitted and how many beacons are in reserve (never above the carry limit).
export function beaconKit(pilot) {
  const fit=pilot?.loadoutId?resolvePilotLoadout(pilot):undefined;
  const part=fit?.installed.find(item=>getFittingOutfit(item.id)?.navBeacons===true);
  const profile=beaconProfile(part?.id);
  const held=pilot?.account?.ammoReserve?.[beaconAmmoId];
  const reserve=Number.isSafeInteger(held)&&held>0?held:0;
  const stored=pilot?.hyper?.storedBeaconReserve??Math.max(0,reserve-profile.max);
  return {launcher:!!part,carried:Math.max(0,Math.min(reserve-stored,profile.max)),reserve,stored,max:profile.max,rangeM:profile.rangeM,
    cooldownSeconds:profile.cooldownSeconds,eliteMountId:part?.id==='navBeaconLauncher_e'?part.mountId:undefined};
}

// Launch one beacon at the ship's lane position. Returns the beacon, or null with the reason on pilot.jumpMessage.
export function launchBeacon(instance,pilot,dt=0) {
  const member=pilot?.hyper;
  if(!member || member.state!=='lane' || member.fight)return null;
  const kit=beaconKit(pilot);
  if(!kit.launcher){pilot.jumpMessage='No nav beacon launcher is fitted.';return null;}
  if(!kit.carried){pilot.jumpMessage='No nav beacons left.';return null;}
  if((member.beaconCooldown ?? 0)>0){pilot.jumpMessage='The launcher is still cycling.';return null;}
  const beacons=instance.beacons ??= [];
  const beacon={id:'nb'+(instance.nextBeacon=(instance.nextBeacon ?? 0)+1),slot:member.slot,owner:pilot.id,x:Math.round(member.u),y:Math.round(member.v),z:Math.round(laneMetres(member))};
  const distant=['fading','lost','edge'].includes(member.zone);
  if(kit.eliteMountId){
    beacon.rangeM=kit.rangeM;
    if(distant&&!member.farpostLaunched){
      member.farpostLaunched=true;
      if(startEliteCooldown(instance,pilot,'navBeaconLauncher_e',kit.eliteMountId))beacon.extendedUntilTick=instance.tick+TICK_HZ*35;
    }
  }
  beacons.push(beacon);
  pilot.account.ammoReserve[beaconAmmoId]=kit.reserve-1;
  member.storedBeaconReserve=kit.stored;
  member.beaconCooldown=kit.cooldownSeconds;
  pilot.jumpMessage='Nav beacon launched. Clear within '+beaconRangeOf(instance,beacon)/1000+' km of it · '+(kit.carried-1)+' left.';
  return beacon;
}

// Once per tick for each lane member: the launcher cycle and a pending launch request (the hyperBeacon message).
export function stepBeacons(instance,pilot,dt) {
  const member=pilot.hyper;
  if(member.beaconCooldown>0)member.beaconCooldown=Math.max(0,member.beaconCooldown-dt);
  if(!pilot.hyperBeaconRequested)return;
  pilot.hyperBeaconRequested=false;
  launchBeacon(instance,pilot);
}

// What the pilot's client shows: every beacon of the wing with a bearing (own beacons marked), the nearest own one and the kit.
export function navView(instance,pilot,pose,at) {
  const member=pilot.hyper,kit=beaconKit(pilot);
  const beacons=(instance.beacons ?? []).map(beacon=>{
    const own=beacon.slot===member.slot;
    const distance=Math.hypot(beacon.x-at.x,beacon.y-at.y,beacon.z-at.z);
    return {id:beacon.id,own,x:Math.round(beacon.x),y:Math.round(beacon.y),z:Math.round(beacon.z),distanceM:Math.round(distance),...bearingOf(pose,at,beacon),inRange:own && distance<=beaconRangeOf(instance,beacon)};
  }).sort((a,b)=>a.distanceM-b.distanceM);
  const nearest=beacons.find(beacon=>beacon.own) ?? null;
  return {launcher:kit.launcher,carried:kit.carried,max:kit.max,rangeM:kit.rangeM,placed:beacons.filter(beacon=>beacon.own).length,beacons,nearest,
    cooldown:Math.round((member.beaconCooldown ?? 0)*10)/10};
}
