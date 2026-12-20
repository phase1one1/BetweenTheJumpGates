// Gate facing (2026-12-05): each system's gate moved onto a radius from the system centre and turned to point outward
// (content/systems/system-bodies.json `gate`; packages/sim/gate-frame.mjs). A save made before has ships, runs and seats placed
// beside the old gate (on the station's axis facing +z). These repairs carry them into the new gate's frame, rigidly.
import {gatePair,repinDefinition,repinPoint} from '../../packages/sim/gate-repin.mjs';
import {currentGateLayout,gateDir,gateYawOf} from '../../packages/sim/gate-frame.mjs';
import {legacyRestrictedGate} from './restricted-systems.mjs';

const NEAR=2500;// a ship this close to the old gate was queuing, crossing or holding at it
const SHIP_LISTS=['traffic','ambientTraffic','raiders','targets'];
const finite=value=>Number.isFinite(value);
const LEGACY='axial-before-2026-12-05',UNKNOWN='unknown';
const recordedLayout=target=>[currentGateLayout,LEGACY,UNKNOWN].includes(target?.gateLayout)?target.gateLayout:undefined;
const savedPairs=new Map();

export function savedGatePair(systemId) {
  if(savedPairs.has(systemId))return savedPairs.get(systemId);
  const pair=gatePair(systemId),legacy=pair&&legacyRestrictedGate(systemId);
  if(!legacy)return pair;
  const restricted={now:pair.now,legacy};
  savedPairs.set(systemId,restricted);
  return restricted;
}

function savedWorldGate(world,systemId) {
  const recorded=recordedLayout(world);
  if(recorded)return {layout:recorded};
  const site=Array.isArray(world?.sites)&&world.sites.find(entry=>entry?.kind==='gate'&&entry.id==='gate');
  const pair=site&&savedGatePair(systemId);
  if(!pair)return {layout:UNKNOWN};
  const matches=gate=>Math.hypot(site.x-gate.x,site.y-gate.y,site.z-gate.z)<1&&Math.abs(gateYawOf(site)-gateYawOf(gate))<.001;
  if(matches(pair.now))return {layout:currentGateLayout};
  // Early v7 saves predate the private Rim approach's 1 km sideways clearance.
  if(matches(pair.legacy)||(systemId==='outer_veil'&&matches({...pair.legacy,x:0})))return {layout:LEGACY,pair:{now:pair.now,legacy:site}};
  return {layout:UNKNOWN};
}

// Read the stored gate sites and audit markers before an earlier migration or world restore can change the evidence.
export function savedGateLayouts(saved) {
  const applied=new Set(Array.isArray(saved.appliedMigrations)?saved.appliedMigrations:[]);
  const worldPass=applied.has('2026-12-05-gate-facing-world');
  const worlds=new Map(Object.entries(saved.worlds??{}).map(([id,world])=>{
    const inferred=savedWorldGate(world,id);
    return [id,worldPass&&inferred.layout===LEGACY&&!recordedLayout(world)?{layout:UNKNOWN}:inferred];
  }));
  const layouts=new Set([...worlds.values()].map(world=>world.layout));
  // A prior run pass may have already moved a point into the overlap. Only a consistently old save proves an unmarked run is old.
  const runs=applied.has('2026-12-05-gate-facing-runs')||(!layouts.has(LEGACY)&&layouts.has(currentGateLayout))
    ?currentGateLayout:layouts.has(LEGACY)&&!layouts.has(currentGateLayout)&&!worldPass?LEGACY:UNKNOWN;
  return {worlds,runs,seatPass:applied.has('2026-12-05-gate-facing-seat')};
}

// With a known legacy layout, proximity selects the objects the original gate move carried.
function carryObject(object,pair) {
  if(!object || object.gateMoved || !finite(object.x) || !finite(object.y) || !finite(object.z))return false;
  const {now,legacy}=pair,dx=object.x-legacy.x,dy=object.y-legacy.y,dz=object.z-legacy.z;
  if(Math.hypot(dx,dy,dz)>=NEAR)return false;
  const frame={yaw:now.yaw??0},p=gateDir(frame,dx,dy,dz);
  Object.assign(object,{x:now.x+p.x,y:now.y+p.y,z:now.z+p.z,gateMoved:true});
  if(finite(object.yaw))object.yaw+=frame.yaw;
  if(finite(object.vx) && finite(object.vz)){const v=gateDir(frame,object.vx,object.vy??0,object.vz);Object.assign(object,{vx:v.x,vy:v.y,vz:v.z});}
  // The queue slot and the crossing line were for the old gate: the pilot asks again, a held vortex run ends.
  delete object.gateStage;
  if(object.jump && ['charging','crossing'].includes(object.jump.phase))delete object.jump;
  return true;
}

export function carryWorldToNewGate(world,systemId,evidence=savedWorldGate(world,systemId)) {
  if(!world||typeof world!=='object')return 0;
  const {layout}=evidence;
  const pair=layout===LEGACY?(evidence.pair??savedGatePair(systemId)):null;
  let moved=0;
  if(pair){
    const resolvePair=()=>pair;
    const carryShip=ship=>{
      const destination=ship?.missionRoute?.destination;
      const next=destination&&repinPoint(systemId,destination,resolvePair);
      if(next)ship.missionRoute.destination=next;
      const from=ship?.missionGateRun?.from;
      const start=from&&repinPoint(systemId,[from.x,from.y,from.z],resolvePair);
      if(start)[from.x,from.y,from.z]=start;
      if(carryObject(ship,pair))moved++;
    };
    for(const key of SHIP_LISTS)for(const ship of Array.isArray(world[key])?world[key]:[])carryShip(ship);
    for(const wave of Array.isArray(world.fleetWaves)?world.fleetWaves:[])for(const ship of Array.isArray(wave?.members)?wave.members:[])carryShip(ship);
  }
  world.gateLayout=layout===LEGACY?currentGateLayout:layout;
  return moved;
}
export function carrySeatToNewGate(seat,layouts) {
  if(!seat||typeof seat!=='object')return false;
  const world=layouts?.worlds.get(seat.systemId);
  const layout=recordedLayout(seat)??(seat.gateMoved||layouts?.seatPass?currentGateLayout:world?.layout??UNKNOWN);
  const pair=layout===LEGACY&&!seat.docked&&typeof seat.systemId==='string'?(world?.pair??savedGatePair(seat.systemId)):null;
  const moved=pair?carryObject(seat,pair):false;
  seat.gateLayout=layout===LEGACY?currentGateLayout:layout;
  return moved;
}

export function repinRunDefinitions(graph,layouts) {
  let changed=0;
  const resolvePair=id=>layouts?.worlds.get(id)?.pair??savedGatePair(id);
  for(const run of Array.isArray(graph?.runs)?graph.runs:[]) {
    const snapshot=run?.definitionSnapshot;
    if(!snapshot||run.stage!=='active')continue;
    const layout=recordedLayout(run)??layouts?.runs??UNKNOWN;
    if(layout!==LEGACY){run.gateLayout=layout;continue;}
    const next=repinDefinition(snapshot,resolvePair);
    if(next!==snapshot){run.definitionSnapshot=next;changed++;}
    // Deferred waves and spawned groups keep copies of their authored positions.
    for(const group of Object.values(run.groups??{})){
      if(group?.config)group.config=repinDefinition(group.config,resolvePair);
    }
    for(const wave of Array.isArray(run.waves)?run.waves:[]){
      const systemId=run.groups?.[wave?.group]?.systemId;
      const position=systemId&&repinPoint(systemId,wave.position,resolvePair);
      if(position)wave.position=position;
    }
    run.gateLayout=currentGateLayout;
  }
  return changed;
}
