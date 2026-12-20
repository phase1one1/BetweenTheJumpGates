import {hullBound,hullDistance} from './compound-sweep.mjs';
import {pilotDefeatTickRate} from './pilot-defeat.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {duelPermission} from './pilot-duels.mjs';

export const BLAST_WARNING_SECONDS=3;
const afterglowTicks=2*pilotDefeatTickRate;
const profiles={
  light:{blastRadius:95,damage:65},medium:{blastRadius:175,damage:100},
  heavy:{blastRadius:310,damage:155},capital:{blastRadius:500,damage:235},
};

// Cosmetic reactor events keep the standard pressure-front scale while their
// zero damage radius excludes them from every combat and threat check.
export const visualBlastRadius=event=>event.blastRadius||profiles[event.blastClass]?.blastRadius||0;

// The hull dimensions follow the flight model, including industrial haulers
// and authored mission ships that lack a fleet fit or share a fighter's name.
export function shipBlastProfile(ship){
  const boxes=shipBoxes(ship.kind && ship.hp!==undefined?{...ship,hp:undefined,maxHp:undefined}:ship);
  const radius=Math.max(...boxes.map(b=>Math.max(Math.abs(b.x)+b.hx,Math.abs(b.y)+b.hy,Math.abs(b.z)+b.hz)));
  const blastClass=radius>=64?'capital':radius>=38?'heavy':radius>=18?'medium':'light';
  return {radius,blastClass,...profiles[blastClass]};
}

const pilotKey=p=>p.legalId ?? p.id;
function blastAuthority(world,craft,ownerId){
  const owner=world.pilots.get(ownerId) ?? (craft.account?craft:null);
  if(!owner)return null;
  const duelId=[...world.pilots.values()].map(p=>duelPermission(owner,p)).find(Boolean);
  return {instigator:pilotKey(owner),duelId,generation:owner.account.shipGeneration ?? 0};
}

export function enqueueShipBlast(world,craft,ownerId,authority=undefined,{cosmetic=false}={}){
  if(world.impacts.some(hit=>hit.detonateTick!==undefined && !hit.detonated && hit.targetId===craft.id))return;
  const {radius,blastClass,blastRadius}=shipBlastProfile(craft);
  const detonateTick=world.tick+BLAST_WARNING_SECONDS*pilotDefeatTickRate;
  const hullId=craft.hullId ?? (craft.escortRaider?'kestrel':craft.kind==='patrol'?'aurora':
    craft.kind || craft.from || craft.to?'lantern':'drone');
  const event={id:++world.serial,tick:world.tick,detonateTick,expiresAt:detonateTick+afterglowTicks,
    layer:'destruction',targetId:craft.id,targetName:craft.name,ownerId,
    hullId,
    x:craft.x,y:craft.y,z:craft.z,yaw:craft.yaw??0,pitch:craft.pitch??0,roll:craft.roll??0,
    vx:craft.vx??0,vy:craft.vy??0,vz:craft.vz??0,radius,blastClass,blastRadius:cosmetic?0:blastRadius,
    playerDefeat:!!craft.account,subjectKey:craft.account?pilotKey(craft):undefined,
    detonated:false,remaining:BLAST_WARNING_SECONDS,
    authority:authority===undefined?blastAuthority(world,craft,ownerId):authority};
  world.impacts.push(event);
  return event;
}

export function blastDamage(event,ship){
  if(!(event.blastRadius>0))return 0;
  const boxes=shipBoxes(ship);
  if(Math.hypot(event.x-ship.x,event.y-ship.y,event.z-ship.z)>=event.blastRadius+hullBound(boxes))return 0;
  const distance=hullDistance(ship,event,boxes);
  return profiles[event.blastClass].damage*Math.max(0,1-distance/event.blastRadius);
}

export function blastCanHitPilot(world,event,pilot){
  const a=event.authority;
  if(!a)return true;
  if(a.instigator===pilotKey(pilot))return a.generation===(pilot.account.shipGeneration ?? 0);
  if(!a.duelId)return false;
  const instigator=[...world.pilots.values()].find(other=>pilotKey(other)===a.instigator);
  return Boolean(instigator && duelPermission(instigator,pilot)===a.duelId);
}

export function advanceShipBlasts(world,dt,detonate){
  for(const event of world.impacts){
    if(event.detonateTick===undefined || event.detonated || event.tick===world.tick)continue;
    event.remaining=Math.max(0,event.remaining-dt);
    event.detonateTick=world.tick+Math.round(event.remaining*pilotDefeatTickRate);
    event.expiresAt=event.detonateTick+afterglowTicks;
    if(event.remaining>1e-8)continue;
    event.detonated=true;
    detonate(world,event);
  }
}

// Saves store time remaining. A restarted host has a new simulation tick origin.
export function savedShipBlasts(world){
  return world.impacts.filter(event=>event.detonateTick!==undefined && !event.detonated);
}
export function restoreShipBlasts(world,events){
  for(const event of events??[]){
    const remainingTicks=Math.round(event.remaining*pilotDefeatTickRate);
    const detonateTick=world.tick+remainingTicks;
    world.impacts.push({...event,id:++world.serial,tick:detonateTick-BLAST_WARNING_SECONDS*pilotDefeatTickRate,
      detonateTick,expiresAt:detonateTick+afterglowTicks});
  }
}
