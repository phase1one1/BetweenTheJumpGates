// Transient, system-local alerts: a confirmed incident marks a pilot for this
// faction here only. Ships still acquire through their ordinary sensors.
import {TICK_HZ} from './tick-rate.mjs';
const alerts=new WeakMap(),hits=new WeakMap();
const ALERT_SECONDS=180,MAX_ALERTS=32,HIT_SECONDS=2,MAX_HITS=128;
const NAVIES=new Set(['earth','narn','centauri','minbari','drazi']);
export function notePilotAttack(world,ship,pilot,dealt){
  if(!world||typeof ship?.id!=='string'||!pilot||!(dealt>0))return;
  const now=world.tick??0,entries=hits.get(world)??new Map();
  for(const [id,hit] of entries)if(now<hit.tick||now-hit.tick>HIT_SECONDS*TICK_HZ)entries.delete(id);
  entries.delete(ship.id);entries.set(ship.id,{pilotId:pilot.id,legalId:pilot.legalId??pilot.id,tick:now});
  while(entries.size>MAX_HITS)entries.delete(entries.keys().next().value);
  hits.set(world,entries);
}
export function recentPilotAttack(world,ship){
  const hit=hits.get(world)?.get(ship?.id),now=world?.tick??0;
  if(!hit||now<hit.tick||now-hit.tick>HIT_SECONDS*TICK_HZ)return null;
  return {pilotId:hit.pilotId,legalId:hit.legalId,tick:hit.tick};
}
export function alertFaction(world,faction,pilot,origin){
  if(!world?.pilots||world.pilots.get(pilot?.id)!==pilot||!NAVIES.has(faction)||!origin||![origin.x,origin.y,origin.z].every(Number.isFinite))return false;
  const now=world.tick??0,entries=(alerts.get(world)??[]).filter(row=>row.until>now&&world.pilots.get(row.pilot.id)===row.pilot&&!(row.faction===faction&&row.pilot===pilot));
  entries.push({faction,pilot,until:now+ALERT_SECONDS*TICK_HZ});
  alerts.set(world,entries.slice(-MAX_ALERTS));return true;
}
export function factionAlertApplies(world,faction,pilot){
  const now=world.tick??0;
  return Boolean(alerts.get(world)?.some(row=>row.faction===faction&&row.pilot===pilot&&row.until>now&&world.pilots.get(pilot.id)===pilot));
}
