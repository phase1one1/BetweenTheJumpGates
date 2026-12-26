import {applyHit,recoverFromNpcDefeat} from './combat-strike.mjs';
import {localContactPoint} from './compound-sweep.mjs';
import {launchFrame} from './combat-vectors.mjs';
import {sweptNeighbours} from './flight-collisions.mjs';
import {destroyShip} from './ship-destruction.mjs';
import {resolvePrizeDamage} from './boarding.mjs';
import {shipBoxes,evacuationHullScale} from './ship-boxes.mjs';
import {blastCanHitPilot} from './ship-blast.mjs';
import {shroudMasked} from './mission-shroud.mjs';
import {safeSpace} from './space-law.mjs';
import {duelPermission} from './pilot-duels.mjs';
import {eliteUtilityShieldDelay} from './elite-utility-traits.mjs';
import {eliteSystemShieldDelay} from './elite-system-traits.mjs';
import {driveLevel,driveSockets,driveSurge,exhaustHull,npcDriveLevel,plumeLength,plumeWidth,PLUME_SOCKET_OFFSET,PLUME_THRESHOLD} from './drive-plume.mjs';
import {CAPITAL_FIRE_LIFE,REACTOR_FIRE_LIFE,flameBubble,hotWreckLobes} from './wreck-fireballs.mjs';

const exhaustPower=84; // raw thermal HP per second, comparable to a held White Star beam
const wreckPower=40;
const maxWrecks=24;
const axes=['x','y','z'];
const driveStates=new WeakMap();
const wreckStates=new WeakMap();
const heatClocks=new WeakMap();
const clamp=value=>Math.max(0,Math.min(1,value));
const interval=(lo,hi)=>Math.max(0,hi-lo);

// Integrate the portion of the segment inside a quadratic boundary. Both
// boundaries below are distance squared minus a linearly changing radius squared.
function inside(a,b,c,lo,hi){
  if(hi<=lo)return 0;
  if(Math.abs(a)<1e-10){
    if(Math.abs(b)<1e-10)return c<0?hi-lo:0;
    return b>0?interval(lo,Math.min(hi,-c/b)):interval(Math.max(lo,-c/b),hi);
  }
  const d=b*b-4*a*c;
  if(d<=0)return a<0?hi-lo:0;
  const center=-b/(2*a),half=Math.sqrt(d)/(2*Math.abs(a));
  const middle=interval(Math.max(lo,center-half),Math.min(hi,center+half));
  return a>0?middle:hi-lo-middle;
}

function coneExposure(from,to,{x,y,z,sign,length,radius}){
  const x0=from[0]-x,y0=from[1]-y,z0=sign*(from[2]-z);
  const dx=to[0]-from[0],dy=to[1]-from[1],dz=sign*(to[2]-from[2]);
  if(!dz && (z0<0||z0>length))return 0;
  const atBase=dz?-z0/dz:0,atTip=dz?(length-z0)/dz:1;
  const lo=Math.max(0,Math.min(atBase,atTip)),hi=Math.min(1,Math.max(atBase,atTip));
  const r=radius*(1-z0/length),dr=-radius*dz/length;
  return inside(dx*dx+dy*dy-dr*dr,2*(x0*dx+y0*dy-r*dr),x0*x0+y0*y0-r*r,lo,hi);
}

function bubbleExposure(from,to,bubble){
  const {first,last,lo,hi}=bubble;
  const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z;
  const x=from.x+dx*lo-first.x,y=from.y+dy*lo-first.y,z=from.z+dz*lo-first.z;
  const vx=dx*(hi-lo)-last.x+first.x,vy=dy*(hi-lo)-last.y+first.y,vz=dz*(hi-lo)-last.z+first.z;
  const r=first.radius,dr=last.radius-r;
  return (hi-lo)*inside(vx*vx+vy*vy+vz*vz-dr*dr,2*(x*vx+y*vy+z*vz-r*dr),x*x+y*y+z*z-r*r,0,1);
}

const inFlight=ship=>ship.hull>0 && !ship.docked && !ship.jump && !ship.destroyed && !ship.inTransit && !ship.darkContact &&
  !ship.trainingRecoverySeconds && !ship.gateTransit && ship.withdrawal!=='transit' && !ship.missionGateRun &&
  !ship.missionGateArrive && !ship.missionGateIncoming && !shroudMasked(ship);

function exhaust(ship,start,dt,target){
  if(ship.disabled){driveStates.delete(ship);return;}
  const layout=driveSockets(exhaustHull(ship,target));
  if(!layout.some(channel=>channel.length))return;
  const thrust=ship.account?ship.drivePlume??ship.longitudinalThrust??0:
    npcDriveLevel((ship.x-start.x)/dt,(ship.y-start.y)/dt,(ship.z-start.z)/dt,ship.yaw??0,ship.pitch??0);
  const state=driveStates.get(ship)??{levels:[0,0],surge:0};
  const scale=ship.id==='evacuation-transport'?evacuationHullScale:1;
  const burn=ship.overdrive===true?1:0;
  const surge=driveSurge(state.surge,burn,dt/2);
  state.surge=driveSurge(state.surge,burn,dt);
  let reach=0;
  const cones=[];
  for(let i=0;i<layout.length;i++){
    const sign=i?1:-1,targetLevel=clamp(-thrust*sign),reverse=i===1,boost=reverse?0:surge;
    const level=driveLevel(state.levels[i],targetLevel,dt/2);
    state.levels[i]=driveLevel(state.levels[i],targetLevel,dt);
    if(!(level>PLUME_THRESHOLD))continue;
    for(const [x,y,z,diameter] of layout[i]){
      const nozzleZ=z+sign*PLUME_SOCKET_OFFSET;
      const length=plumeLength(diameter,level,boost,reverse),radius=diameter*plumeWidth(level,boost)/2;
      cones.push({x:x*scale,y:y*scale,z:nozzleZ*scale,sign,length:length*scale,radius:radius*scale,level});
      reach=Math.max(reach,Math.hypot(Math.abs(x)+radius,Math.abs(y)+radius,Math.max(Math.abs(nozzleZ),Math.abs(nozzleZ+length*sign)))*scale);
    }
  }
  driveStates.set(ship,state);
  if(cones.length)return {source:ship,reach,cones,name:'Engine exhaust'};
}

function wreckCenter(event,age){
  const drift=event.blastClass==='capital'?age:0;
  return {x:event.x+(event.vx??0)*drift,y:event.y+(event.vy??0)*drift,z:event.z+(event.vz??0)*drift};
}

function burningWrecks(world,dt){
  const wrecks=[];
  const now=heatClocks.get(world)??0;
  heatClocks.set(world,now+dt);
  for(let i=world.impacts.length-1;i>=0&&wrecks.length<maxWrecks;i--){
    const event=world.impacts[i];
    if(!event.detonated || !(event.blastRadius>0))continue;
    let state=wreckStates.get(event);
    if(!state){
      if(event.detonateTick!==world.tick-1)continue;
      state={born:now,lobes:hotWreckLobes(event,shipBoxes(event))};
      wreckStates.set(event,state);
    }
    const start=now-state.born;
    const maxLife=event.blastClass==='capital'?CAPITAL_FIRE_LIFE:REACTOR_FIRE_LIFE;
    if(start>=maxLife)continue;
    // Keep the event on the existing impact stream until the flames cool so
    // pilots arriving midway see the same hot wreck as pilots already here.
    event.expiresAt=Math.max(event.expiresAt,world.tick+2);
    const beginning=wreckCenter(event,start),ending=wreckCenter(event,start+dt);
    const id='heat-wreck:'+event.id;
    const reach=event.radius*4+event.blastRadius*.52;
    wrecks.push({...ending,id,beginning,hazard:{event,reach,lobes:state.lobes,start,dt,name:'Burning wreckage'}});
  }
  return wrecks;
}

function wreckBubbles({event,lobes,start,dt}){
  const attitude={x:0,y:0,z:0,yaw:event.yaw??0,pitch:event.pitch??0,roll:event.roll??0};
  const bubbles=[];
  for(const lobe of lobes){
    const loAge=Math.max(start,lobe.delay),hiAge=Math.min(start+dt,lobe.limit);
    if(hiAge<=loAge)continue;
    const center=launchFrame(attitude,lobe.vent);
    const dir=lobe.capital?launchFrame(attitude,lobe.dir):{x:lobe.dir[0],y:lobe.dir[1],z:lobe.dir[2]};
    const at=age=>{
      const {travel,radius}=flameBubble(event,lobe,age),wreck=wreckCenter(event,age);
      return {x:wreck.x+center.x+dir.x*travel,y:wreck.y+center.y+dir.y*travel,z:wreck.z+center.z+dir.z*travel,radius};
    };
    bubbles.push({first:at(loAge),last:at(hiAge),lo:(loAge-start)/dt,hi:(hiAge-start)/dt});
  }
  return bubbles;
}

function dose(world,hazard,sourcePose,sourceStart,ship,start,dt){
  const {event,source}=hazard;
  if(source===ship || event?.targetId===ship.id)return 0;
  if(event && !event.authority && String(event.ownerId).startsWith('hire:'))return 0;
  if(ship.account){
    if(event && !blastCanHitPilot(world,event,ship))return 0;
    if(source?.account && (safeSpace(world,source) || !duelPermission(source,ship)))return 0;
    if(source?.hireOwnerId!=null)return 0;
  }else if(source?.account || source?.hireOwnerId!=null || event?.authority?.instigator)return 0;
  if(event){
    const bubbles=hazard.bubbles??=wreckBubbles(hazard);
    return dt*wreckPower*bubbles.reduce((max,bubble)=>Math.max(max,bubbleExposure(start,ship,bubble)),0);
  }
  const a=localContactPoint(sourceStart,start),b=localContactPoint(sourcePose,ship);
  return dt*exhaustPower*hazard.cones.reduce((max,cone)=>Math.max(max,coneExposure(a,b,cone)*cone.level),0);
}

function applyHeat(world,ship,hazard,damage){
  const before=ship.hull;
  const event=hazard.event;
  const attacker=hazard.source??{id:event.targetId,name:event.targetName,hullId:event.hullId};
  const layer=applyHit(ship,{damage,damageType:'thermal',fullRange:0,range:1,endDamage:1},0,null,
    {world,kind:'hazard',attacker,weaponName:hazard.name});
  if(!layer)return;
  if(ship.account){
    ship.shieldDelay=eliteUtilityShieldDelay(ship,eliteSystemShieldDelay(ship,1.4,world));
    recoverFromNpcDefeat(world,ship);
  }
  if(!resolvePrizeDamage(world,ship,before)&&!ship.account&&ship.hull<=0)destroyShip(world,ship,null);
}

function heatProtected(world,ship){
  if(ship.account)return safeSpace(world,ship);
  return ship.invulnerable || ship.killableBy || ship.friendGuard || ship.sectorGuard || ship.markGuard || ship.missionDerelict&&ship.disabled;
}

function spreadAxis(contacts){
  let best='x',spread=-1;
  for(const axis of axes){
    let min=Infinity,max=-Infinity;
    for(const ship of contacts){min=Math.min(min,ship[axis]);max=Math.max(max,ship[axis]);}
    if(max-min>spread){best=axis;spread=max-min;}
  }
  return best;
}

export function stepHeatHazards(world,targets,traffic,starts,dt){
  const ships=[...world.pilots.values(),...targets,...traffic];
  const targetRows=new Set(targets);
  const contacts=[],hazards=[],bounds=[],protectedShips=[];
  for(const ship of ships){
    const start=starts.get(ship.id);
    if(!start || !inFlight(ship)){driveStates.delete(ship);continue;}
    const hazard=exhaust(ship,start,dt,targetRows.has(ship));
    contacts.push(ship);hazards.push(hazard);bounds.push(hazard?.reach??0);
    protectedShips.push(heatProtected(world,ship));
  }
  const count=contacts.length;
  const wrecks=burningWrecks(world,dt);
  if(!count || (!wrecks.length && !hazards.some(Boolean)))return;
  const poses=wrecks.length?new Map(starts):starts;
  for(const wreck of wrecks){
    poses.set(wreck.id,wreck.beginning);
    contacts.push(wreck);hazards.push(wreck.hazard);bounds.push(wreck.hazard.reach);
  }
  const neighbours=sweptNeighbours(contacts,poses,bounds,spreadAxis(contacts)),strongest=[];
  const measure=(i,j)=>{
    const hazard=hazards[i];
    if(!hazard || j>=count || protectedShips[j])return;
    const source=contacts[i],ship=contacts[j],start=poses.get(ship.id),sourceStart=poses.get(source.id);
    for(const axis of axes){
      const minShip=Math.min(start[axis],ship[axis]),maxShip=Math.max(start[axis],ship[axis]);
      if(minShip>Math.max(sourceStart[axis],source[axis])+hazard.reach || maxShip<Math.min(sourceStart[axis],source[axis])-hazard.reach)return;
    }
    const damage=dose(world,hazard,source,sourceStart,ship,start,dt);
    if(damage>(strongest[j]?.damage??0))strongest[j]={hazard,damage};
  };
  for(let i=0;i<count;i++)for(const j of neighbours[i]??[]){measure(i,j);measure(j,i);}
  for(let i=0;i<count;i++)if(strongest[i])applyHeat(world,contacts[i],strongest[i].hazard,strongest[i].damage);
}
