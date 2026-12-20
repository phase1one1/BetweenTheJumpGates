// Armed stations (owner 2026-12-03, 2.3 sanctuary set piece). A port may carry weapon batteries (content: `batteries` on a port in
// content/systems/epsilon-ports.json). A battery is silent until a mission effect orders it:
//   {type:'stationFire',systemId,portId,group,delay?}  the batteries fire at the living ships of that mission group (a ship flagged
//     `killableBy:'station'` can be destroyed only by them: named-killer.mjs);
//   {type:'bombard',systemId,portId,group,delay?}      the living ships of that group fire their own guns at the station (visible
//     impacts, no station damage model).
// Both go through fireTrafficWeapon (npc-firing.mjs), the function every NPC gun uses: same aim, beam, falloff and accuracy rules.
// Orders live on the run (`run.stationFire`, `run.bombard`), so a saved run resumes them; timers are sim seconds.
import epsilonPorts from '../../content/systems/epsilon-ports.json' with {type:'json'};
import regionalPorts from '../../content/systems/regional-ports.json' with {type:'json'};
import {fleetWeapons} from './fleet-roster.mjs';
import {fireTrafficWeapon} from './npc-firing.mjs';
import {trafficWeapon} from './flight-traffic.mjs';
import {npcCapacitor,npcCooldown} from './npc-energy.mjs';
import {killerId} from './named-killer.mjs';

export const MAX_BATTERIES=16;
const finite=value=>Number.isFinite(value)?value:0;
// The batteries of one port, from content.
export function batteriesOf(systemId,portId){
  const port=systemId===epsilonPorts.systemId?epsilonPorts.ports.find(row=>row.id===portId):regionalPorts.ports.find(row=>row.systemId===systemId&&row.id===portId);
  return Array.isArray(port?.batteries)?port.batteries.slice(0,MAX_BATTERIES):[];
}
const gunners=new WeakMap();// runtime gunner records (own aim seed per battery), never saved
function gunnerOf(world,id){
  let table=gunners.get(world);if(!table){table=new Map();gunners.set(world,table);}
  let craft=table.get(id);if(!craft){craft={id,hullId:'station-battery',kind:'station',boardable:false,x:0,y:0,z:0,vx:0,vy:0,vz:0,yaw:0,pitch:0,roll:0,batteryCycle:0};table.set(id,craft);}
  return craft;
}
const living=ship=>ship&&!ship.destroyed&&ship.hull>0&&!ship.inTransit&&!ship.docked&&!ship.jump
  &&!ship.missionRetiring&&ship.missionVortex?.kind!=='depart'&&Number.isFinite(ship.x);
const reach=(from,to)=>Math.hypot(to.x-from.x,to.y-from.y,to.z-from.z);
const face=(craft,target)=>{
  const dx=target.x-craft.x,dy=target.y-craft.y,dz=target.z-craft.z;
  craft.yaw=Math.atan2(dx,dz);craft.pitch=Math.atan2(dy,Math.hypot(dx,dz));
};
// A fire order outlives its node while its group still has a living ship, and that group is not released meanwhile: the grid finishes what it
// started (owner playtest 2026-12-04, 2.3: the Narn cruiser jumped before the grid finished the warship, and the warship was left at the gate).
export const stationTargetsLeft=ships=>ships.some(ship=>!ship.destroyed&&ship.hull>0&&!ship.missionDeparted&&!ship.despawned);
// An order counts down its optional delay before it begins.
export function orderReady(order,dt){
  if(!order)return false;
  if(order.delay>0){order.delay=Math.max(0,order.delay-dt);return false;}
  return true;
}
// The batteries fire at the nearest living target in reach. `targets` are the group's ships. Returns the number of shots started.
export function stepStationFire(world,order,targets,dt){
  const site=world.sites?.find(row=>row.id===order.portId);
  if(!site)return 0;
  order.cool??={};
  let fired=0;
  for(const battery of batteriesOf(world.systemId,order.portId)){
    const cool=Math.max(0,finite(order.cool[battery.id])-dt);order.cool[battery.id]=cool;
    if(cool>0)continue;
    const base=fleetWeapons[battery.weapon];if(!base)continue;
    const muzzle={x:site.x+battery.offset[0],y:site.y+battery.offset[1],z:site.z+battery.offset[2]};
    const range=battery.range??base.range;
    const target=targets.filter(living).map(ship=>[ship,reach(muzzle,ship)]).filter(([,gap])=>gap<=range).sort((a,b)=>a[1]-b[1])[0]?.[0];
    if(!target)continue;
    const craft=gunnerOf(world,killerId('station',order.portId,battery.id));
    Object.assign(craft,muzzle);face(craft,target);
    const weapon={...base,id:battery.weapon,damage:base.damage*(battery.damageScale??1),range,fullRange:battery.fullRange??Math.min(base.fullRange??range,range),
      battery:[{id:battery.id,offset:[0,0,0]}],salvoSize:1,offset:[0,0,0]};
    fireTrafficWeapon(world,craft,target,weapon);
    order.cool[battery.id]=battery.cooldown??base.cooldown;fired++;
  }
  return fired;
}
// Bombardment: each living ship of the group fires its main gun at the station while the station is in its reach. The aim point is a
// pseudo target at the berth plus `aim`; impacts land on the station's own hull (a recorded 'structure' hit, no damage model).
export function stepBombard(world,order,ships,dt,{intercept=false}={}){
  const site=world.sites?.find(row=>row.id===order.portId);
  if(!site)return 0;
  const aim=order.aim??[0,0,0],target={id:'station:'+order.portId,x:site.x+aim[0],y:site.y+aim[1],z:site.z+aim[2],vx:0,vy:0,vz:0,hull:1e6,maxHull:1e6,shield:0,armor:0,docked:false,faction:'station',invulnerable:true};// the aim point deflects every round: no station damage model
  target.bombardPort=site.id;
  order.cool??={};
  let fired=0;
  for(const ship of ships.filter(living)){
    const cool=Math.max(0,finite(order.cool[ship.id])-dt);order.cool[ship.id]=cool;
    if(ship.disabled||ship.missionHold||ship.missionPost)continue;
    if(intercept){
      // Station fire is this anchored ship's fallback. While it has a contact
      // trainingResponse alone owns the main gun and ticks responseDelay.
      if(!ship.missionAnchored||ship.aggressor||ship.npcTarget||ship.missionCeased||ship.missionHoldFire||
        ship.missionVortex||ship.missionGateIncoming||ship.missionGateArrive||ship.missionDepart||ship.missionDeparted||
        ship.missionGateRun||ship.missionWithdrawing||ship.missionFleeing||ship.retreating||ship.withdrawal||
        ship.crippled||ship.shieldRestartRemaining>0)continue;
      ship.responseDelay=Math.max(cool,finite(ship.responseDelay)-dt);
      if(ship.responseDelay>0)continue;
    }else if(cool>0)continue;
    const weapon=trafficWeapon(ship);
    if(!weapon||reach(ship,target)>weapon.range)continue;
    if(intercept||ship.missionCeased)face(ship,target);
    const before=fired;
    for(let shot=0;shot<(weapon.salvoSize??1);shot++){
      if(npcCapacitor(ship)<weapon.energyCost)break;
      ship.capacitor-=weapon.energyCost;
      fireTrafficWeapon(world,ship,target,weapon);fired++;
    }
    if(intercept&&fired===before)continue;
    order.cool[ship.id]=npcCooldown(ship,weapon);
    if(intercept)ship.responseDelay=order.cool[ship.id];
  }
  return fired;
}
