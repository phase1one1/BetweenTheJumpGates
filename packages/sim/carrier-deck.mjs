// One finite complement per hull. A slot follows its fighter across sorties.
// Only the caller creates/removes world entities, keeping both traffic paths
// on the same flight deck rules without pulling their registries into this file.
import {fleetFits} from './fleet-roster.mjs';
import {between,launchFrame,length,unit} from './combat-vectors.mjs';
import {hullExtents,localContactPoint} from './compound-sweep.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {clearLaunch} from './fleet-clearance.mjs';
import {contactSpeedLimit} from './jump-timing.mjs';
import {brakingSpeed,npcLimits,slewFacing,steerVelocity} from './npc-performance.mjs';
import {planetDetour,worldBodies} from './planet-flight.mjs';

const launchSpacing=1.5,serviceSeconds=20,launchDuration=2;
const complement=carrier=>fleetFits[carrier?.hullId]?.fighterComplement;
const operational=ship=>ship&&!ship.destroyed&&!ship.disabled&&!ship.crippled&&!ship.inTransit&&ship.hull>0;

export function deckFor(carrier){
  const fit=complement(carrier);
  if(!fit)return null;
  // Old waves may have spent their entire complement. Never grant them a second one.
  const initial=carrier.fighterComplementLaunched?'lost':'ready';
  return carrier.carrierDeck??={
    slots:Array.from({length:Math.min(fit.maxLaunches,fit.launchMounts.length)},()=>({state:initial})),
    cooldown:0,recalling:false
  };
}

export function tickDeck(carrier,dt){
  const deck=deckFor(carrier);
  if(!deck||!Number.isFinite(dt)||dt<=0||!operational(carrier))return deck;
  deck.cooldown=Math.max(0,deck.cooldown-dt);
  for(const slot of deck.slots){
    if(slot.state!=='service')continue;
    slot.remaining=Math.max(0,slot.remaining-dt);
    if(slot.remaining<=1e-9){
      slot.state='ready';
      delete slot.remaining;
    }
  }
  return deck;
}

export function bayPoint(carrier,index){
  const offset=complement(carrier)?.launchMounts[index]?.offset;
  if(!offset)return null;
  const {x,y,z}=launchFrame(carrier,offset);
  return {x,y,z};
}

// Clear the launch side of a moving hull before pursuit takes the helm.
function launchVector(carrier,point){
  const out=unit(between(carrier,point));
  const yaw=Math.atan2(out.x,out.z),pitch=Math.atan2(out.y,Math.hypot(out.x,out.z));
  const vx=(carrier.vx??0)+100*out.x,vy=(carrier.vy??0)+100*out.y,vz=(carrier.vz??0)+100*out.z;
  return {yaw,pitch,vx,vy,vz};
}
export function beginLaunch(carrier,craft,point){
  const motion=launchVector(carrier,point);
  return Object.assign(craft,point,motion,{speed:Math.hypot(motion.vx,motion.vy,motion.vz),launchSeconds:launchDuration,status:'Launching from '+carrier.name});
}

export function clearBay(ship,dt){
  if(!ship.launchSeconds)return false;
  const clearing=operational(ship)&&!ship.missionDepart&&!ship.missionRetiring&&!ship.retreating&&!ship.withdrawal&&
    ship.carrierRecallSeconds===undefined;
  if(clearing&&Number.isFinite(dt)&&dt>0){
    const step=Math.min(ship.launchSeconds,dt);
    ship.x+=ship.vx*step;ship.y+=ship.vy*step;ship.z+=ship.vz*step;
    ship.launchSeconds-=step;
  }
  if(!clearing||ship.launchSeconds<=1e-9){
    delete ship.launchSeconds;
    if(ship.status?.startsWith('Launching from '))delete ship.status;
  }
  return clearing;
}

export function launchNext(carrier,make,world){
  const deck=deckFor(carrier);
  if(!deck||deck.recalling||deck.cooldown>1e-9||!operational(carrier))return null;
  for(const [index,slot] of deck.slots.entries()){
    if(slot.state!=='ready')continue;
    const point=bayPoint(carrier,index);
    if(!point||![point.x,point.y,point.z].every(Number.isFinite))continue;
    if(world){
      const {vx:x,vy:y,vz:z}=launchVector(carrier,point);
      if(!clearLaunch(world,carrier,point,{x,y,z},launchDuration,complement(carrier).hullId))continue;
    }
    const fighter=make(index,point,complement(carrier).hullId);
    if(!fighter?.id||deck.slots.some(other=>other.id===fighter.id))continue;
    fighter.carrierId=carrier.id;
    fighter.carrierSlot=index;
    slot.state='flying';
    slot.id=fighter.id;
    deck.cooldown=launchSpacing;
    return fighter;
  }
  return null;
}

function assignment(carrier,craft){
  if(!craft?.id||craft.carrierId!==carrier?.id||!Number.isInteger(craft.carrierSlot))return null;
  const slot=deckFor(carrier)?.slots[craft.carrierSlot];
  return slot?.state==='flying'&&slot.id===craft.id?slot:null;
}

export function recoverFighter(carrier,craft){
  const slot=assignment(carrier,craft);
  if(!slot||!operational(carrier)||!operational(craft))return false;
  delete slot.id;
  slot.state='service';
  slot.remaining=serviceSeconds;
  return true;
}

export function loseFighter(carrier,craft){
  const slot=assignment(carrier,craft);
  if(!slot)return false;
  delete slot.id;
  slot.state='lost';
  return true;
}

// Both bays are outboard. Cross the dorsal or ventral side before turning
// inboard so a fighter returning from the opposite flank avoids the hull.
function approachPoint(carrier,craft,bay){
  const [side,,along]=complement(carrier).launchMounts[craft.carrierSlot].offset;
  const [x,y,z]=localContactPoint(carrier,craft);
  if(x*Math.sign(side)>=Math.abs(side)-5)return bay;
  // Cross only when the fighter, including its own turn, clears the
  // carrier's tallest local box. The whole approach turns with the deck.
  const clear=hullExtents(shipBoxes(carrier)).y+hullExtents(shipBoxes(craft)).radius+12;
  const height=Math.max(85,Math.abs(side),clear/.8),above=y>=0?height:-height;
  if(Math.abs(y)<height*.8){
    // Rise clear on the near side without cutting in toward the hull.
    return launchFrame(carrier,[x,above,z]);
  }
  return launchFrame(carrier,[side,above,along]);
}

// Only a low-speed contact relative to the moving bay completes recovery.
// The caller then retires the fighter and reports the landing to its group.
export function approachBay(world,carrier,craft,dt){
  if(!assignment(carrier,craft)||!operational(carrier)||!operational(craft)||!Number.isFinite(dt)||dt<=0)return false;
  const bay=bayPoint(carrier,craft.carrierSlot);
  const {vx=0,vy=0,vz=0}=carrier;
  const speed=Math.hypot((craft.vx??0)-vx,(craft.vy??0)-vy,(craft.vz??0)-vz);
  if(length(between(craft,bay))<=8&&speed<=contactSpeedLimit)return true;
  const approach=approachPoint(carrier,craft,bay);
  const detour=planetDetour(craft,approach,160,worldBodies(world)??[]);
  const delta=between(craft,detour??approach),distance=length(delta),limits=npcLimits(craft);
  const factor=Math.min(limits.speedLimit,brakingSpeed(limits.accel,distance))/(distance||1);
  steerVelocity(craft,{x:delta.x*factor+(detour?0:vx),y:delta.y*factor+(detour?0:vy),z:delta.z*factor+(detour?0:vz)},dt,limits);
  slewFacing(craft,delta.x,delta.y,delta.z,dt,limits);
  return false;
}
