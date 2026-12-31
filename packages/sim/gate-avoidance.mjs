import {stationBodies} from './station-bodies.mjs';
import {nearbyAsteroids} from './outer-asteroids.mjs';
import {steeringBodies} from './broken-planet.mjs';
import {hullBound} from './compound-sweep.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {rockBroken} from './asteroid-fracture.mjs';
import {trafficContacts} from './flight-traffic.mjs';

// Room side of the gate autopilot's obstacle avoidance. It builds the keep-out spheres the pure helm
// (gate-staging.mjs) steers around, and watches for contact: a ship that sits against geometry for
// contactSeconds backs off to a detour point and re-plans with a wider margin, and gives up the helm after
// maxRetries. The spheres and the detour are published with the stage, so the client predicts the same helm.
export const baseClearance=60;
export const contactSeconds=3;
export const maxRetries=3;
const detourReach=380,detourSeconds=9;
const rockRange=900,rockClearance=36;
const round=value=>Math.round(value);

// Static keep-out spheres: station hulls, the planet. The gate is not here: the ship stages on
// the near side of it, and a ship beyond the staging plane already swings out around it (stagingWaypoint).
function fixedSpheres(world,pilot,clearance) {
  const spheres=[];
  for(const body of stationBodies(world)) {
    if(body.id==='gate')continue;
    spheres.push([body.x,body.y,body.z,hullBound(body.boxes)+clearance]);
  }
  for(const body of steeringBodies(world,pilot.id)) {
    const radius=body.radius+body.clearance+clearance;
    // A pilot who is among the pieces of a broken planet is led out of them, not along them.
    spheres.push([body.x,body.y,body.z,body.field ? Math.min(radius,Math.max(0,Math.hypot(pilot.x-body.x,pilot.y-body.y,pilot.z-body.z)-2)) : radius]);
  }
  return spheres;
}

// Dynamic keep-out spheres: other ships (NPC traffic, fleet ships, hunters, targets, pilots in free flight).
// A ship is a sphere of its hull bound + the pilot's own hull + shipMargin, at its position now and where it will
// be after a short lookahead (velocity measured from the last tick, kept in the stage, so it is deterministic and
// needs nothing from the ship). These are the spheres [x,y,z,r,1,moving] (the sixth is 1 for a ship that is under way); the helm stands off from one that
// sits on the staging slot instead of flying into it. Pilots who are themselves staging or jumping are left out:
// they fly the same helm to their own slots and the slot rings are spaced for it.
export const shipRange=1800,shipMargin=40,shipLookahead=1.5,maxShipSpheres=12;
const lookaheadSteps=[0,.5,1];

export function otherShips(world,pilot) {
  // Recalled hires match their captain's gate motion. Yielding to their own
  // predicted positions can keep the captain steering away from the slot.
  // Disabled hires remain obstacles, just like other wrecks.
  // A patrol pursuing a scan (mission-scenarios.mjs) follows close behind and keeps its own distance: dodging it would hold its quarry at the gate.
  const ships=trafficContacts(world).filter(ship=>ship.disabled || (ship.hireOwnerId==null || ship.hireOwnerId!==pilot.id) && !ship.missionPursuit?.active);
  for(const target of world.targets ?? [])if(!(target.hp<=0) && !target.destroyed)ships.push(target);
  for(const other of world.pilots.values())
    if(other!==pilot && !other.docked && !other.jump && !other.gateStage && !other.trainingRecoverySeconds)ships.push(other);
  return ships;
}

// Once per tick: remember where each nearby ship was, to measure its velocity. Not published.
export function trackShips(world,pilot,stage,dt) {
  const last=stage.shipLast ?? new Map(),next=new Map(),speed=new Map();
  for(const ship of otherShips(world,pilot)) {
    if(!Number.isFinite(ship.x) || Math.hypot(ship.x-pilot.x,ship.y-pilot.y,ship.z-pilot.z)>shipRange+400)continue;
    const key=String(ship.id),before=last.get(key);
    next.set(key,[ship.x,ship.y,ship.z]);
    if(before && dt>0) {
      const v=[(ship.x-before[0])/dt,(ship.y-before[1])/dt,(ship.z-before[2])/dt];
      // A route rebase or respawn is a jump in position, not motion.
      speed.set(key,Math.hypot(...v)>500?[0,0,0]:v);
    }
  }
  stage.shipLast=next;
  stage.shipVelocity=speed;
}

function shipSpheres(world,pilot,stage,hull,extra) {
  const velocities=stage?.shipVelocity,found=[];
  for(const ship of otherShips(world,pilot)) {
    if(!Number.isFinite(ship.x))continue;
    const distance=Math.hypot(ship.x-pilot.x,ship.y-pilot.y,ship.z-pilot.z);
    if(distance>shipRange+hullBound(shipBoxes(ship)))continue;
    found.push({ship,distance});
  }
  found.sort((a,b)=>a.distance-b.distance || String(a.ship.id).localeCompare(String(b.ship.id)));
  const spheres=[];
  for(const {ship} of found.slice(0,maxShipSpheres)) {
    const radius=hullBound(shipBoxes(ship))+hull+shipMargin+extra*.5;
    const v=velocities?.get(String(ship.id)) ?? [0,0,0];
    const moving=Math.hypot(...v)>3;
    for(const step of moving?lookaheadSteps:[0]) {
      const t=step*shipLookahead;
      spheres.push([ship.x+v[0]*t,ship.y+v[1]*t,ship.z+v[2]*t,radius,1,moving?1:0]);
    }
  }
  return spheres;
}

export function stagingObstacles(world,pilot,extra=0,stage) {
  const hull=hullBound(shipBoxes(pilot)),clearance=baseClearance+hull+extra;
  const spheres=fixedSpheres(world,pilot,clearance);
  spheres.push(...shipSpheres(world,pilot,stage,hull,extra));
  for(const rock of nearbyAsteroids(world,pilot,rockRange)) {
    if(rockBroken(world,rock))continue;
    spheres.push([rock.x,rock.y,rock.z,rock.radius+hull+rockClearance+extra]);
  }
  // Only what can matter this tick: near the ship or large enough to be on the way.
  return spheres.filter(([x,y,z,r])=>Math.hypot(x-pilot.x,y-pilot.y,z-pilot.z)<r+rockRange+4000)
    .map(sphere=>sphere.map(round));
}

// One tick, before the helm is computed. Returns false when the autopilot has run out of ways round.
export function planAvoidance(world,pilot,stage,dt) {
  const extra=stage.extraClearance ?? 0;
  trackShips(world,pilot,stage,dt);
  stage.obstacles=stagingObstacles(world,pilot,extra,stage);
  const detour=stage.detour;
  if(detour && (Math.hypot(pilot.x-detour.x,pilot.y-detour.y,pilot.z-detour.z)<60 || stage.elapsed>detour.until))delete stage.detour;
  const touching=pilot.lastCollision && world.tick-pilot.lastCollision.tick<=3;
  stage.contact=touching?(stage.contact ?? 0)+dt:Math.max(0,(stage.contact ?? 0)-dt*.5);
  if(stage.contact<=contactSeconds)return true;
  stage.contact=0;
  stage.retries=(stage.retries ?? 0)+1;
  if(stage.retries>maxRetries)return false;
  stage.extraClearance=extra+45;
  stage.obstacles=stagingObstacles(world,pilot,stage.extraClearance,stage);
  // Back straight away from the nearest keep-out sphere (or reverse along the nose when none is close).
  let away,gap=Infinity;
  for(const [x,y,z,r] of stage.obstacles) {
    const distance=Math.hypot(pilot.x-x,pilot.y-y,pilot.z-z);
    if(distance-r<gap){gap=distance-r;away=[(pilot.x-x)/(distance||1),(pilot.y-y)/(distance||1),(pilot.z-z)/(distance||1)];}
  }
  if(!away || gap>400) {
    const cp=Math.cos(pilot.pitch);
    away=[-Math.sin(pilot.yaw)*cp,-Math.sin(pilot.pitch),-Math.cos(pilot.yaw)*cp];
  }
  stage.detour={x:round(pilot.x+away[0]*detourReach),y:round(pilot.y+away[1]*detourReach),z:round(pilot.z+away[2]*detourReach),
    until:stage.elapsed+detourSeconds};
  return true;
}
