import market from '../../content/systems/commodities.json' with {type:'json'};
import {commissionCaptain} from './npc-captains.mjs';
import {crewShip} from './npc-pilots.mjs';
import {simRandom} from './sim-random.mjs';
import {MAX_SECURITY} from './local-effects.mjs';
import {liveMissionTraffic} from './encounter-locations.mjs';
import {chanceQuiet} from './story-quiet.mjs';
import {battleTheatre} from './battle-theatres.mjs';
import {npcShipCount} from './fleet-roster.mjs';
import {shipBudgetFor} from './traffic-profile.mjs';
export const frontierPatrolRadius=4000;

// Typical resale proceeds across the markets which list each commodity.
const quotes = new Map();
for (const marketTable of [...Object.values(market.profiles), ...Object.values(market.localQuotes)]) {
  for (const [id, [, resale]] of Object.entries(marketTable)) {
    const prices = quotes.get(id) ?? [];
    prices.push(resale);
    quotes.set(id, prices);
  }
}
const prices = Object.fromEntries([...quotes].map(([id, values]) =>
  [id, values.reduce((a, b) => a + b, 0) / values.length]));

// What a hold is worth to a raider, in credits. The hyperspace ambush odds read the same figure.
export function cargoValueOf(account) {
  let value=0;
  for(const hold of [account,...(account.hires??[]).slice(0,4)]){
    value+=(hold.crates||0)*40+(hold.ore||0)*20;
    for (const [id, count] of Object.entries(hold.commodityCargo ?? {})) value += (prices[id] ?? 0) * count;
  }
  return value;
}

export function raiderProbability(account) {
  const value = cargoValueOf(account);
  return 0.08 + 0.52 * value / (value + 200);
}

// Match the fleet charter's change in piracy weight, once per unscripted roll.
export function securedRaiderChance(chance,security=0){
  const level=Number.isFinite(security)?Math.max(-MAX_SECURITY,Math.min(MAX_SECURITY,security)):0;
  return Math.min(.9,chance*(1-level/MAX_SECURITY));
}

export const frontierRaiderSystems = new Set(['meridian_spur','wayfarer','riftwatch','farpoint_relay','sigma_957',
  'kar_desh_belt','thorn_pass','silent_spire','gorash','carthage_reach','zagros']);

export function launchRaider(world, pilot, mission = false) {
  const raiders = world.raiders ??= [];
  if (raiders.some(ship => ship.aggressor === pilot.id && !ship.destroyed)) return;
  if (!mission && battleTheatre(world) && npcShipCount(world,{includeIncoming:true})>=shipBudgetFor(world.systemId,world.warLevel)) return;
  const angle = (pilot.yaw || 0) + 0.6;
  let id;
  do { id='interceptor-'+ ++world.serial; } while (raiders.some(ship=>ship.id===id));
  const ship={
    id, kind: 'raider', hullId: 'starfury',
    motivation:mission?'Intercept the relief convoy':'Steal cargo from passing ships',
    flightPlan:'Intercept the carrier, then return to the gate',
    name: mission ? 'Relay Nine raider' : 'Raider interceptor', status: 'Intercepting traffic',
    x: pilot.x + 390 * Math.sin(angle), y: pilot.y + 54, z: pilot.z + 390 * Math.cos(angle),
    yaw: angle + Math.PI, pitch: 0, hull: 65, maxHull: 65, shield: 56, maxShield: 56,
    armor: 18, maxArmor: 18, aggressor: pilot.id, alertSeconds: 65, responseDelay: 2
  };
  crewShip(ship,'outlaw');
  commissionCaptain(ship,'pirate',undefined,mission?'standard':undefined,world.systemId);
  raiders.push(ship);
  pilot.account.lawNotice = mission ? 'Relay Nine picked up your transmission. Raider interceptor inbound.'
    : 'Unidentified fighter on an intercept course. Break contact or defend your ship.';
}

export function advanceRaiders(world, dt, move, random = simRandom(world)) {
  world.raiders = (world.raiders ?? []).filter(ship => {
    if (ship.destroyed)return false;
    if (ship.frontierEventId || ship.bountyContract || ship.withdrawal || ship.disabled || ship.ambush)return true;
    const target = world.pilots.get(ship.aggressor);
    if(target && Math.hypot(ship.x-target.x,ship.y-target.y,ship.z-target.z)<1400 && move(world,ship,dt))return true;
    Object.assign(ship,{withdrawal:'approach',gateOffset:0,aggressor:null,alertSeconds:0,status:'Withdrawing to the jumpgate'});
    return true;
  });
  if (!frontierRaiderSystems.has(world.systemId) || world.tradeRestricted) return;
  for (const pilot of world.pilots.values()) {
    const centerDistance=Math.hypot(pilot.x,pilot.y,pilot.z);
    if (centerDistance>frontierPatrolRadius) continue;
    if (pilot.docked || pilot.jump || pilot.trainingRecoverySeconds || Math.abs(pilot.speed)<10 || chanceQuiet(world,pilot)) continue;
    if (world.raiders.some(ship => ship.aggressor === pilot.id)) continue;
    if (world.sites.some(site => ['port','gate'].includes(site.kind)
      && Math.hypot(site.x-pilot.x,site.y-pilot.y,site.z-pilot.z)<site.radius+350)) continue;
    pilot.raiderTravelSeconds = (pilot.raiderTravelSeconds ?? 0) + dt;
    if (pilot.raiderTravelSeconds < 45) continue;
    pilot.raiderTravelSeconds = 0;
    const chance=raiderProbability(pilot.account)*centerDistance/frontierPatrolRadius;
    const security=world.security;
    const level=security&&!liveMissionTraffic(world)?security:0;
    if (world.raiders.length < 3 && random() < securedRaiderChance(chance,level)) launchRaider(world, pilot);
  }
}
