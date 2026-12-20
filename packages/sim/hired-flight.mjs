import {describeLoadout,retrofitClass} from './flight-content.mjs';
import {combatSystems} from './loadout-swap.mjs';
import {NPC_CAPACITY} from './npc-energy.mjs';
import {crewShip} from './npc-pilots.mjs';
import {flyToward,npcLimits,slewFacing,steerVelocity} from './npc-performance.mjs';
import {worldBodies} from './planet-flight.mjs';
import {gateLocal,gatePoint} from './gate-frame.mjs';
import {moveAlertTraffic,protectedPilot,trafficContacts,usableWeaponRange} from './flight-traffic.mjs';
import {safeSpace} from './space-law.mjs';
import {veiled} from './combat-math.mjs';
import {portById} from './port-services.mjs';
import {deployedHires,flyingHires,hiredContacts,hireThreat,setHiredContacts,silentRunning} from './hired-contacts.mjs';
import {occupiedHold} from './cargo.mjs';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const mount=gun=>({id:gun.mountId,offset:gun.offset});
const bounded=(value,max)=>Number.isFinite(value)?Math.max(0,Math.min(max,value)):max;
const maxPursuit=1800,interceptRange=3600;

// Use the shipyard fit, including its actual magazines and PD. No merchant
// stock, salvage manifest, copied account or second source of ammunition.
function launch(pilot,contract,position){
  const fit=describeLoadout(contract.loadoutId);
  if(!fit||fit.hullId!==contract.hullId)return;
  const {maxHull,maxArmor,maxShield}=combatSystems(fit);
  const {primary,secondary}=fit.weaponGroups;
  const saved=contract.condition;
  const groups=[...secondary,...primary.filter(gun=>gun!==fit.primary)].map(gun=>({
    id:gun.mountId,weapon:gun,mounts:[mount(gun)],ammo:gun.ammo?gun.rounds:null,
    arc:gun.pointDefense?'pd':'forward'
  }));
  const ship={
    id:'hire:'+pilot.id+':'+contract.id,hireOwnerId:pilot.id,hireId:contract.id,contract,
    name:contract.name,hullId:contract.hullId,kind:'escort',captainTier:contract.captainTier==='veteran'?'veteran':'standard',legalRole:'civilian',canDisable:false,
    ...position,yaw:pilot.yaw,pitch:pilot.pitch,roll:0,vx:0,vy:0,vz:0,speed:0,
    maxHull,maxArmor,maxShield,hull:bounded(saved?.hull,maxHull),armor:bounded(saved?.armor,maxArmor),
    shield:bounded(saved?.shield,maxShield),shieldDelay:bounded(saved?.shieldDelay??0,10),
    capacitor:bounded(saved?.capacitor,NPC_CAPACITY),
    hireGun:{...fit.primary,battery:[mount(fit.primary)],salvoSize:1},hireGroups:groups,
    npcGroups:groups.map((group,i)=>({cooldown:.5+.4*i,ammo:group.ammo===null?null:Math.floor(bounded(saved?.ammo?.[i],group.ammo))}))
  };
  crewShip(ship,'civilian');
  if(retrofitClass[ship.hullId]==='cargo')ship.kind='freighter';
  return ship;
}

function slot(world,pilot,index){
  const gate=pilot.gateStage??pilot.jump;
  if(gate&&Number.isInteger(gate.slot)&&world.gate){
    // Two outer rings clear of the 55/110 m pilot slots. They require no
    // ready seat. The same slot travels with the captain through the vortex.
    const angle=gate.slot*Math.PI/3+(index%2?Math.PI/6:0)+(gate.slot>=6?Math.PI/12:0);
    const radius=index<2?190:275;
    return gatePoint(world.gate,Math.cos(angle)*radius,Math.sin(angle)*radius,gateLocal(world.gate,pilot).z);
  }
  const side=index%2?1:-1,rank=1+Math.floor(index/2),lateral=side*rank*95,trail=55*rank;
  const c=Math.cos(pilot.yaw),s=Math.sin(pilot.yaw);
  return {x:pilot.x+c*lateral-s*trail,y:pilot.y+32*rank,z:pilot.z-s*lateral-c*trail};
}

export function syncHiredFlight(world){
  const previous=deployedHires(world),next=[];
  for(const pilot of world.pilots.values()){
    const hires=flyingHires(world,pilot);
    for(let i=0;i<Math.min(hires.length,4);i++){
      const hire=hires[i];
      const ship=previous.find(other=>other.hireOwnerId===pilot.id&&other.contract===hire)??launch(pilot,hire,slot(world,pilot,i));
      if(!ship)continue;
      ship.inTransit=!!pilot.jump;
      ship.gateTransit=!!pilot.gateStage;
      ship.slot=i;
      next.push(ship);
    }
  }
  setHiredContacts(world,next);
}

function selectThreat(world,pilot,ship,contacts,pursue){
  if(pilot.gateStage||protectedPilot(world,pilot)||veiled(pilot)||silentRunning(world,pilot))return;
  const reach=usableWeaponRange(ship);
  let nearest,score=Infinity;
  for(const other of contacts){
    const range=distance(ship,other);
    if(range>(pursue?Math.max(reach,interceptRange):reach)||safeSpace(world,other)||!hireThreat(world,pilot,other))continue;
    if(pursue&&distance(pilot,other)>interceptRange)continue;
    const cost=range-(other.id===ship.npcTarget?250:0);
    if(cost<score){nearest=other;score=cost;}
  }
  return nearest;
}

export function advanceHiredFlight(world,dt){
  const ships=hiredContacts(world);
  if(!ships.length)return;
  const contacts=trafficContacts(world);
  for(const ship of ships){
    const pilot=world.pilots.get(ship.hireOwnerId);
    const position=slot(world,pilot,ship.slot);
    ship.aggressor=null;
    if(ship.inTransit&&pilot.jump.phase!=='charging'){
      Object.assign(ship,position,{yaw:pilot.yaw,pitch:pilot.pitch,vx:pilot.vx,vy:pilot.vy,vz:pilot.vz,speed:pilot.speed,
        npcTarget:null,status:'Jumping with captain'});
      continue;
    }
    const hold=pilot.hireHold&&!pilot.gateStage&&!pilot.jump;
    const pursue=!hold&&ship.kind==='escort'&&distance(ship,pilot)<maxPursuit&&ship.hull>ship.maxHull*.25;
    const target=selectThreat(world,pilot,ship,contacts,pursue);
    ship.npcTarget=target?.id??null;
    if(target&&pursue&&moveAlertTraffic(world,ship,dt,{closeOnNpc:true})){
      ship.status='Intercepting '+target.name;
      continue;
    }
    ship.status=hold?'Holding position':pilot.gateStage||pilot.jump?'Regrouping at gate':'Flying with '+pilot.name;
    if(hold)steerVelocity(ship,{x:0,y:0,z:0},dt);
    else flyToward(ship,[position.x,position.y,position.z],npcLimits(ship).speedLimit,dt,
      {world,formationAnchor:pilot,avoidPlanet:worldBodies(world),face:!target});
    if(target)slewFacing(ship,target.x-ship.x,target.y-ship.y,target.z-ship.z,dt);
  }
}

// Flush after collisions, fire and blasts, before a dock, recovery or system
// transfer can remove the physical ship. Condition is bounded by the fit.
export function settleHiredFlight(world){
  if(!deployedHires(world).length)return;
  const losses=new Map();
  for(const ship of deployedHires(world)){
    const pilot=world.pilots.get(ship.hireOwnerId),hire=ship.contract;
    if(!pilot?.account?.hires?.includes(hire))continue;
    if(ship.destroyed||ship.hull<=0){
      pilot.account.hires=pilot.account.hires.filter(other=>other!==hire);
      const messages=losses.get(pilot)??[];
      messages.push(hire.name+' destroyed · '+occupiedHold(hire)+' cargo units lost');
      losses.set(pilot,messages);
      continue;
    }
    const {maxHull,maxArmor,maxShield}=ship;
    hire.condition={maxHull,maxArmor,maxShield,hull:bounded(ship.hull,maxHull),armor:bounded(ship.armor,maxArmor),
      shield:bounded(ship.shield,maxShield),shieldDelay:bounded(ship.shieldDelay,10),capacitor:bounded(ship.capacitor,NPC_CAPACITY),
      ammo:ship.hireGroups.map(({ammo},i)=>ammo===null?0:Math.floor(bounded(ship.npcGroups[i].ammo,ammo)))};
  }
  for(const [pilot,messages] of losses)pilot.account.lawNotice=messages.join('. ')+'.';
}

// Standard maintenance is included in the duty rate where the port offers it.
export function dockHiredFlight(world,pilot){
  pilot.hireHold=false;
  const hangar=(world.privatePort??portById.get(pilot.portId))?.services?.hangar;
  if(!hangar||world.tradeRestricted||(pilot.account.localHeat?.[world.systemId]??0)>=2)return;
  for(const hire of pilot.account.hires??[]){
    const saved=hire.condition;
    if(!saved)continue;
    if(hangar.repair)Object.assign(saved,{hull:saved.maxHull,armor:saved.maxArmor,shield:saved.maxShield,shieldDelay:0,capacitor:NPC_CAPACITY});
    if(hangar.rearm&&hangar.outfitter!==false)delete saved.ammo;
  }
}
