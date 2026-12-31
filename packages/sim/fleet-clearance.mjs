// Clearance in normal space. Docking, gate crossings and shared jump
// choreography have their own frames and must not be displaced mid-run.
import {shipBoxes} from './ship-boxes.mjs';
import {hullExtents,hullDistance,hullBound,projectileSweep,compoundSweep} from './compound-sweep.mjs';
import {stationBodies} from './station-bodies.mjs';
import {launchFrame} from './combat-vectors.mjs';
import {worldBodies,worldGlobes} from './planet-flight.mjs';
import {combatAsteroids} from './outer-asteroids.mjs';
import {rockBroken} from './asteroid-fracture.mjs';
import {hullClass} from './formations.mjs';
import {activeFleetContacts} from './fleet-roster.mjs';
import {avoidanceGoal} from './gate-staging.mjs';

const separation=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const radius=ship=>hullExtents(shipBoxes(ship)).radius;
const large=ship=>{const kind=hullClass(ship.hullId);return kind==='capital'||kind==='cruiser';};

function* neighbours(world,ship){
  const groups=[world.traffic,world.ambientTraffic,world.raiders,world.pilots?.values(),activeFleetContacts(world)];
  for(const group of groups)for(const other of group??[]){
    if(other===ship||other.destroyed||other.missionDeparted||other.departed||other.docked||other.jump||other.trainingRecoverySeconds||
      !Number.isFinite(other.x)||!Number.isFinite(other.y)||!Number.isFinite(other.z))continue;
    if(other.inTransit){
      // Reserve the exit of an already opening jump point for the next
      // group in the same action list. Never shift the jump in progress.
      const fx=other.missionVortex;
      if(fx?.kind!=='arrive'||fx.age!==0)continue;
      const [x,y,z]=fx.shared?.target??fx.anchor.map((v,i)=>2*v-[other.x,other.y,other.z][i]);
      yield {...other,x,y,z};
    }else yield other;
  }
}

function rocks(world,at,range){
  if(!world.systemId||world.combatSpace||world.hyper)return [];
  return combatAsteroids(world,at,range).filter(rock=>!rockBroken(world,rock));
}

// Resolve actual conflicts only. Search nearest rings first and favour
// vertical displacement to preserve authored lateral firing lines.
const directions=[[0,1,0],[0,-1,0],[1,0,0],[-1,0,0],[0,0,1],[0,0,-1],
  ...[1,-1].flatMap(x=>[1,-1].map(y=>[x*Math.SQRT1_2,y*Math.SQRT1_2,0]))];
export function clearFleetSpawn(world,ship){
  if(!large(ship))return;
  const r=radius(ship)+10,step=Math.max(30,r*.5),limit=step*8;
  const fixed=stationBodies(world).filter(body=>separation(ship,body)<=hullBound(body.boxes)+r+limit);
  const obstacles=[...rocks(world,ship,r+limit),...(worldBodies(world)??[])];
  for(const other of neighbours(world,ship)){
    const size=radius(other);
    if(separation(ship,other)<=r+size+limit)obstacles.push({x:other.x,y:other.y,z:other.z,radius:size});
  }
  const clear=p=>obstacles.every(o=>separation(p,o)>=r+o.radius+(o.clearance??0))&&
    fixed.every(body=>hullDistance(body,p,body.boxes)>=r);
  if(clear(ship))return;
  for(let n=1;n<=8;n++)for(const [dx,dy,dz] of directions){
    const p={x:ship.x+dx*n*step,y:ship.y+dy*n*step,z:ship.z+dz*n*step};
    if(clear(p)){Object.assign(ship,p);return;}
  }
}

// Use a row of small envelopes along an elongated station rather than
// a sphere the length of Babylon 5. Group nearby boxes once in local space.
const stationEnvelopes=new WeakMap();
function stationParts(boxes){
  if(stationEnvelopes.has(boxes))return stationEnvelopes.get(boxes);
  const cells=new Map();
  for(const b of boxes){
    const centre=[b.x,b.y,b.z].map(v=>Math.round(v/100)*100);
    const key=centre.join(',');
    const size=Math.hypot(b.x-centre[0],b.y-centre[1],b.z-centre[2])+Math.hypot(b.hx,b.hy,b.hz);
    if(size>(cells.get(key)?.size??0))cells.set(key,{centre,size});
  }
  const parts=[...cells.values()];
  stationEnvelopes.set(boxes,parts);
  return parts;
}

const coast=(ship,seconds)=>({x:ship.x+seconds*(ship.vx??0),y:ship.y+seconds*(ship.vy??0),z:ship.z+seconds*(ship.vz??0),
  yaw:ship.yaw,pitch:ship.pitch,roll:ship.roll});

// A small craft on its way out goes round the capital ships between it and the exit. In a fight it steers by its target instead.
export function exitWaypoint(world,ship,goal){
  const obstacles=[];
  if(!large(ship))for(const other of neighbours(world,ship)){
    if(!large(other)||separation(ship,other)>900+radius(other))continue;
    obstacles.push([other.x,other.y,other.z,radius(other)+radius(ship)+12]);
  }
  return avoidanceGoal(ship,goal,obstacles);
}

// Use the same tangent steering as the gate helm. Only the velocity
// direction changes. Orders, destination checks and aim use the real goal.
export function fleetWaypoint(world,ship,goal,collisionTarget){
  if(!world||!large(ship)||world.hyper||world.combatSpace)return goal;
  const r=radius(ship)+32,reach=Math.min(separation(ship,goal),900),obstacles=[];
  const add=(p,size,moving=false)=>{
    // An occupied endpoint has no tangent path. Request the same
    // deliberate stand-off the gate helm uses for an occupied slot.
    if(separation(ship,p)<reach+r+size)obstacles.push([p.x,p.y,p.z,r+size,moving||separation(goal,p)<r+size]);
  };
  for(const station of stationBodies(world)){
    if(station.id==='gate'||separation(ship,station)>reach+r+hullBound(station.boxes))continue;
    for(const {centre,size} of stationParts(station.boxes))add(launchFrame(station,centre),size);
  }
  for(const rock of rocks(world,ship,reach+r))add(rock,rock.radius);
  for(const other of neighbours(world,ship)){
    if(other===collisionTarget||!large(other))continue;
    // The same radius gates add() below. Reject distant ships before predicting
    // their three-second course against every oriented hull box.
    if(separation(ship,other)>=reach+r+radius(other))continue;
    // Within a moving group the larger hull keeps course, with a stable
    // tie-break. Parked hulls always have priority.
    const sameRoute=ship.missionGroup&&ship.missionGroup===other.missionGroup;
    if(sameRoute&&other.speed>1&&(radius(ship)>radius(other)||
      radius(ship)===radius(other)&&String(ship.id)<String(other.id)))continue;
    // Parallel gate streams often overlap each other's bounding *spheres*
    // as they fan out. Only yield to a moving neighbour on a collision
    // course, using its real oriented hull and relative velocity.
    if(other.speed>1&&ship.speed>1&&!compoundSweep(ship,coast(ship,3),shipBoxes(ship),other,coast(other,3),shipBoxes(other)))continue;
    add(other,radius(other),true);
  }
  return avoidanceGoal(ship,goal,obstacles);
}

// Combat steering combines a closing speed and a lateral component. Test
// the resulting course, not the line of sight to the other ship.
export function fleetVelocity(world,ship,velocity){
  if(!large(ship))return velocity;
  const speed=Math.hypot(velocity.x,velocity.y,velocity.z);
  if(speed<1)return velocity;
  // The point represents a heading, not a stop. Project it well past
  // the obstacle scan so even a giant rock isn't treated as the goal.
  const lead=2000/speed;
  const ahead={x:ship.x+velocity.x*lead,y:ship.y+velocity.y*lead,z:ship.z+velocity.z*lead};
  const goal=fleetWaypoint(world,ship,ahead);
  if(goal===ahead)return velocity;
  const gap=separation(ship,goal),scale=(goal.hold?Math.min(gap,speed):speed)/Math.max(1,gap);
  return {x:(goal.x-ship.x)*scale,y:(goal.y-ship.y)*scale,z:(goal.z-ship.z)*scale};
}

// Sweep the fighter's full two-second launch corridor before committing
// a slot. Blocked slots stay ready and can retry when traffic moves on.
export function clearLaunch(world,carrier,point,velocity,seconds,hullId){
  const end={x:point.x+seconds*velocity.x,y:point.y+seconds*velocity.y,z:point.z+seconds*velocity.z};
  const r=radius({hullId})+3;
  for(const station of stationBodies(world)){
    if(Number.isFinite(projectileSweep(point,end,station,station,station.boxes,r)))return false;
  }
  for(const other of neighbours(world,carrier)){
    if(Number.isFinite(projectileSweep(point,end,other,coast(other,seconds),shipBoxes(other),r)))return false;
  }
  const length=separation(point,end);
  for(const body of [...rocks(world,point,length+r),...(worldGlobes(world)??[])]){
    const dx=end.x-point.x,dy=end.y-point.y,dz=end.z-point.z;
    const t=Math.max(0,Math.min(1,((body.x-point.x)*dx+(body.y-point.y)*dy+(body.z-point.z)*dz)/(length*length||1)));
    if(Math.hypot(point.x+dx*t-body.x,point.y+dy*t-body.y,point.z+dz*t-body.z)<body.radius+(body.clearance??0)+r)return false;
  }
  return true;
}
