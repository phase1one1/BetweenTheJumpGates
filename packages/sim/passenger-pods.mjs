import {addEncounterRecovery,recoveryPool,recoveryWitness} from './encounter-recovery.mjs';
import {seasonIncidents} from './encounter-seasons.mjs';
import {pickupRange,transitOffer} from './encounter-transit.mjs';
import {salvageCache} from './salvage-caches.mjs';
import {TICK_HZ} from './tick-rate.mjs';
import {worldRegions} from './world-region.mjs';

const theme=seasonIncidents.find(row=>row.id==='displaced-passengers');
const prefix='passenger-pod-';
const podLive=pod=>pod?.kind==='salvage'&&pod.cacheOwnerId===recoveryPool&&pod.id.startsWith(prefix)&&
  !pod.destroyed&&pod.hull>0&&pod.expiryTicks>0;
const rangeTo=(pilot,pod)=>Math.hypot(pilot.x-pod.x,pilot.y-pod.y,pilot.z-pod.z);
const canRespond=(world,pilot)=>pilot?.account&&world.pilots.get(pilot.id)===pilot&&pilot.hull>0&&
  !pilot.docked&&!pilot.jump&&!pilot.disabled&&!pilot.trainingRecoverySeconds&&!pilot.replayBaseline&&
  !worldRegions.get(world)?.trainingReplay;

export const livePassengerPod=(world,id)=>world.traffic?.find(ship=>ship.id===prefix+id&&podLive(ship));

export function launchPassengerPod(world,source,id){
  return addEncounterRecovery(world,source,prefix+id,position=>({
    ...salvageCache({id:prefix+id,name:source.name+' passenger pod',position,ownerId:recoveryPool}),
    boardable:false
  }));
}

export function displacedPassengerLoss(world,event,ship){
  if(event.theme?.id!==theme.id||!ship?.destroyed||ship.departed||!(ship.hull<=0)||
    worldRegions.get(world)?.trainingReplay||!event.attackerIds.includes(ship.finisherId)||
    Object.keys(ship.damageBy??{}).some(id=>!event.attackerIds.includes(id))||!recoveryWitness(world,ship))return;
  launchPassengerPod(world,ship,event.id);
}

function podOffer(world,pilot,pod){
  return transitOffer(world,pilot,{id:pod.id,theme},0,rangeTo(pilot,pod),'pod');
}

export function passengerPodView(world,pilot){
  if(!canRespond(world,pilot))return null;
  let pod,range=5000;
  for(const contact of world.traffic??[]){
    if(!podLive(contact))continue;
    const distance=rangeTo(pilot,contact);
    if(distance>range)continue;
    pod=contact;range=distance;
  }
  if(!pod)return null;
  const {action,label,terms,blocked}=podOffer(world,pilot,pod);
  return {id:pod.id,freighterId:pod.id,name:pod.name,callsign:pod.name,stage:'safe',broadcast:true,
    line:'Passenger pod transmitting. Approach within '+pickupRange+' m and hail to bring the passengers aboard.',
    subject:theme.title,choices:[{action,label,terms,...(blocked&&{blocked})}],
    distance:Math.round(range),attackerIds:[],claimSeconds:Math.ceil(pod.expiryTicks/TICK_HZ),
    canAccept:false,canAdvance:false,canClaim:false,paid:false};
}

export function passengerPodHail(world,pilot,order,commit){
  if(order.kind!=='traffic'||typeof order.id!=='string'||!order.id.startsWith(prefix))return;
  const pod=world.traffic?.find(contact=>contact.id===order.id&&podLive(contact));
  if(!pod||!canRespond(world,pilot)||rangeTo(pilot,pod)>5000)
    return {name:'Flight communications',line:'This passenger pod is no longer available.'};
  const reply=line=>({name:pod.name,line});
  const offer=podOffer(world,pilot,pod);
  if(!order.action)return reply(offer.blocked??offer.terms);
  if(order.action!==offer.action||order.eventId!==pod.id)return reply('That pickup offer is unavailable.');
  if(offer.blocked)return reply(offer.blocked);
  const previous=pod.destroyed;
  try{
    pilot.account.encounterTransit=offer.transit;
    pod.destroyed=true;
    commit?.();
    return reply(offer.receipt);
  }catch{
    delete pilot.account.encounterTransit;
    if(previous===undefined)delete pod.destroyed;else pod.destroyed=previous;
    return reply('Could not record the pickup. Hail again to retry.');
  }
}
