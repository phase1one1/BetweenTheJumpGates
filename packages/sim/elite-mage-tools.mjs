import {resolvePilotLoadoutSafe as resolvePilotLoadout} from './flight-content.mjs';
import {eliteItemAt,eliteNow,eliteWindow,startEliteCooldown} from './elite-state.mjs';
import {oreBodies,miningDefinition} from './mining.mjs';
import {asteroidAssay,rockBroken,rockReserve,tungstenId} from './asteroid-fracture.mjs';
import {nearbyAsteroids} from './outer-asteroids.mjs';
import {between,dot,launchFrame,length,unit} from './combat-vectors.mjs';
import {planetWall} from './planet-flight.mjs';

const active = new WeakMap();
const probes = new WeakMap();
export const eliteMageProfiles = Object.freeze({
  mirage:Object.freeze({charges:3,cooldownMs:30000,durationMs:10000,decoyScale:1.44}),
  veil:Object.freeze({charges:3,cooldownMs:20000,durationMs:8000}),
  probe:Object.freeze({charges:3,cooldownMs:15000,durationMs:60000,active:true}),
  repair:Object.freeze({charges:3,cooldownMs:30000,durationMs:3000,repairHull:25}),
});

function mounted(pilot,kind) {
  return kind && pilot.loadoutId && resolvePilotLoadout(pilot)?.installed
    .find(({id})=>id==='mage_'+kind+'_e')?.mountId;
}
export const eliteMageProfile = (pilot,kind) => mounted(pilot,kind) ? eliteMageProfiles[kind] : undefined;
export function eliteProbeWaitMs(pilot){
  const id='mage_probe_e',mount=mounted(pilot,'probe');
  return Math.ceil(1000*Math.max(pilot.account?.eliteCooldowns?.[id]??0,eliteItemAt(pilot,mount,id)?.eliteCooldownSeconds??0));
}
function current(pilot,kind) {
  const row=active.get(pilot);
  return row?.kind===kind && row.until>eliteNow(row.world) && row.generation===(pilot.account?.shipGeneration ?? 0) &&
    !pilot.disabled && !pilot.docked && !pilot.jump && mounted(pilot,kind) ? row : undefined;
}
export const activeEliteMageTool = (pilot,kind) => Boolean(current(pilot,kind));
export function cancelEliteMageTool(pilot){
  probes.delete(pilot);
  return active.delete(pilot);
}

function rockInSight(world,pilot) {
  const from=launchFrame(pilot,[0,0,0]);
  return [...oreBodies(world),...nearbyAsteroids(world,pilot,2000)].filter((rock)=>{
    const aim=between(from,rock),distance=length(aim);
    return distance<=2000 && dot(unit(aim),from.direction)>.9 && planetWall(world,from,unit(aim),distance)===null &&
      !rockBroken(world,rock) && rockReserve(world,rock)>0 &&
      (rock.id===miningDefinition.richRockId || asteroidAssay(rock).oreType===tungstenId);
  }).sort((a,b)=>length(between(from,a))-length(between(from,b)) || a.id.localeCompare(b.id))[0];
}

/** Invoked only after ordinary sortie authority and condition gates pass. */
export function activateEliteMageTool(world,pilot,kind,state,wallNow) {
  const profile=eliteMageProfile(pilot,kind),mount=mounted(pilot,kind);
  if (!world || !profile || !mount || pilot.disabled || Math.min(state.charges,profile.charges)<=0 || wallNow<state.readyAt) return false;
  const id='mage_'+kind+'_e',now=eliteNow(world),row=eliteWindow(world,pilot,id,mount);
  const rock=kind==='probe' ? rockInSight(world,pilot) : undefined;
  if (kind==='probe' && (!rock || !startEliteCooldown(world,pilot,id,mount))) {
    pilot.account.toolMessage=rock?'The survey drone is recharging.':'Aim at a visible high-grade deposit within 2 km.';
    return false;
  }
  let duration=profile.durationMs/1000,willDrift=false,repair=0;
  if (kind==='mirage' && pilot.input?.brake && startEliteCooldown(world,pilot,id,mount)) willDrift=true;
  if (kind==='veil' && row.coast>=1-1e-9 && pilot.speed<=.25*pilot.speedLimit && startEliteCooldown(world,pilot,id,mount)) duration=13;
  if (kind==='repair') {
    const emergency=pilot.hull<pilot.maxHull*.3 && now-(row.hullHitAt ?? -Infinity)<=4 && startEliteCooldown(world,pilot,id,mount);
    const immediate=emergency?profile.repairHull:16;
    pilot.hull=Math.min(pilot.maxHull,pilot.hull+immediate);
    if(pilot.hull>=pilot.maxHull)delete pilot.hullScars;
    repair=Math.min(profile.repairHull-immediate,pilot.maxHull-pilot.hull);
    if(!repair)duration=0;
  }
  state.charges=Math.min(state.charges,profile.charges)-1;
  // The successful reading owns a single simulation cooldown, including
  // across storage and refits. A failed survey spends neither time nor charge.
  state.readyAt=rock?0:wallNow+profile.cooldownMs;
  // The approved baselines still use the old sortie charge record. Motion and effects are transient.
  state.activeUntil=0;
  active.set(pilot,{kind,world,started:now,until:now+duration,generation:pilot.account?.shipGeneration ?? 0,repair,
    decoy:willDrift ? {x:pilot.x,y:pilot.y,z:pilot.z,vx:pilot.vx ?? 0,vy:pilot.vy ?? 0,vz:pilot.vz ?? 0} : undefined,
    applied:0});
  if(rock)probes.set(pilot,{world,id:rock.id,until:now+duration,mark:rock,generation:pilot.account?.shipGeneration ?? 0});
  pilot.account.toolMessage=(rock?'High-grade deposit marked for 60 s.':'Elite '+kind+' tool activated.')+' '+state.charges+' charges remain.';
  return true;
}

export function stepEliteMageTools(world,pilot,dt) {
  const veilMount=mounted(pilot,'veil');
  if (veilMount) {
    const state=eliteWindow(world,pilot,'mage_veil_e',veilMount),input=pilot.input ?? {};
    const coasting=!pilot.docked && !pilot.jump && !pilot.disabled && !pilot.overdrive && !input.brake &&
      Math.hypot(input.thrust ?? 0,input.strafe ?? 0,input.lift ?? 0)<.15 && pilot.speed<=.25*pilot.speedLimit;
    state.coast=coasting ? (state.coast ?? 0)+dt : 0;
  }
  const row=active.get(pilot);
  if (!row) return;
  if (row.world!==world || pilot.disabled || pilot.hull<=0 || pilot.docked || pilot.jump || !mounted(pilot,row.kind) ||
      row.generation!==(pilot.account?.shipGeneration ?? 0)) {cancelEliteMageTool(pilot);return;}
  if (row.repair>0) {
    const amount=Math.min(row.repair,3*(eliteNow(world)-row.started));
    pilot.hull=Math.min(pilot.maxHull,pilot.hull+amount-row.applied);
    row.applied=amount;
    if (pilot.hull>=pilot.maxHull) delete pilot.hullScars;
  }
  if (row.until<=eliteNow(world) || (row.kind==='repair' && row.applied>=row.repair))active.delete(pilot);
}

export function noteEliteMageHullHit(world,pilot) {
  const mount=mounted(pilot,'repair');
  if (mount) eliteWindow(world,pilot,'mage_repair_e',mount).hullHitAt=eliteNow(world);
}

export function eliteMageMotion(pilot) {
  if (current(pilot,'veil')) return {forward:.85,lateral:.85,braking:.85};
  if (current(pilot,'repair')) return {forward:.70,lateral:.70};
  const mirage=current(pilot,'mirage');
  if (mirage && eliteNow(mirage.world)-mirage.started<1) return {lateral:.90};
}

export function eliteMageDecoy(pilot) {
  const row=current(pilot,'mirage');
  if (!row) return;
  const drift=row.decoy,t=Math.min(7,eliteNow(row.world)-row.started);
  const x=drift ? drift.x+drift.vx*t : pilot.x;
  const y=drift ? drift.y+drift.vy*t : pilot.y;
  const z=drift ? drift.z+drift.vz*t : pilot.z;
  return {x:x+43.2,y:y+14.4,z:z-43.2};
}

export function eliteOreMark(world,pilot) {
  const survey=probes.get(pilot);
  if (!survey || survey.world!==world || survey.until<=eliteNow(world) ||
      survey.generation!==(pilot.account?.shipGeneration ?? 0) || !mounted(pilot,'probe')) return null;
  const rock=[...oreBodies(world),...nearbyAsteroids(world,survey.mark,1600)].find(({id})=>id===survey.id);
  if (!rock || rockBroken(world,rock) || !(rockReserve(world,rock)>0)) return null;
  const {x,y,z,id,radius}=rock;
  return {id,x,y,z,radius,kind:'asteroid',name:'Homunculus surveyed deposit',remaining:Math.ceil(survey.until-eliteNow(world))};
}
