import goods from '../../content/systems/commodities.json' with {type:'json'};
import {routeScene} from './route-clashes.mjs';
import {routeClashScale} from './route-battle-fleet.mjs';
import {worldRegions} from './world-region.mjs';
import {activeLocalEffects,recordIncidentEffect} from './local-effects.mjs';
import {activeIncidentRelief,incidentPriceReport} from './incident-relief.mjs';
import {salvageCache} from './salvage-caches.mjs';
import {addEncounterRecovery,recoveryPool,recoveryWitness} from './encounter-recovery.mjs';
import {launchPassengerPod,livePassengerPod} from './passenger-pods.mjs';

const merchantCargo={
  'commerce-raid':'preserved-food',
  'relief-defense':'medical-supplies',
  'relief-freighter-ambush':'medical-supplies',
  'zagros-blockade':'medical-supplies'
};
const battleKey=(world,clash)=>'battle-'+world.systemId+'-'+clash.row+'-'+clash.count;
const neutralReport={type:'security',level:0};
const confirmedWreck=ship=>ship?.destroyed&&!ship.departed&&ship.hull<=0&&!!ship.finisherId;

export function battleCargoStatus(ship){
  if(ship?.departed)return 'reached the gate';
  if(confirmedWreck(ship))return 'was destroyed';
  if(!ship||ship.destroyed&&!ship.disabled)return 'is off our scopes';
  if(ship.disabled)return 'is disabled';
  return 'is still on our scopes';
}

export function liveBattleCache(world,key){
  return world.traffic?.find(ship=>ship.id===key+'-cache'&&!ship.destroyed);
}

// While the survivors are leaving, the freighter can still have a more
// definite outcome. Keep the bulletin factual without making patrol changes.
export function recordBattleReport(world,clash,waves,reason){
  const region=worldRegions.get(world),graph=region?.missionGraph;
  if(!graph||region.trainingReplay||clash.authored||clash.phase!=='live'||
    !['decided','withdrew'].includes(reason)||!clash.heard?.length||waves.length!==2)return;
  const ships=waves.flatMap(wave=>wave.members);
  if(!ships.some(ship=>ship.damageBy&&Object.keys(ship.damageBy).length))return;
  const id=battleKey(world,clash),scene=routeScene(clash.row);
  const previous=activeLocalEffects(graph).find(row=>row.incident?.id===id);
  if(previous&&(previous.type==='price'||previous.level!==0))return;
  const major=routeClashScale(world,clash)?.size==='major';
  const incident=major?'Major fleet operation ends':scene?.incident;
  const cargo=ships.find(ship=>ship.kind==='freighter');
  const headline=confirmedWreck(cargo)?cargo.name+' lost':
    incident?incident[0].toUpperCase()+incident.slice(1):'Fleet engagement ends';
  const through=ships.filter(ship=>ship.departed).length;
  const adrift=ships.filter(ship=>ship.disabled&&!ship.departed&&ship.hull>0).length;
  const survivors=[through?through+' reached the jumpgate.':'',adrift?adrift+' disabled in local space.':''].filter(Boolean);
  const body='Traffic control recorded the engagement before the groups broke contact.'+
    (scene?.cargo?' The '+scene.cargo+' '+battleCargoStatus(cargo)+'.':'')+
    (livePassengerPod(world,id)?' Traffic control received an escape pod signal.':'')+
    (survivors.length?' Ships reported: '+survivors.join(' '):'');
  if(previous?.incident.body===body)return;
  if(previous)graph.localEffects=graph.localEffects.map(row=>row===previous?{...row,incident:{id,headline,body}}:row);
  else recordIncidentEffect(graph,world.systemId,{id,headline,body},neutralReport);
}

// The destruction path runs before the wave can be cleaned up. A gate
// departure, disable, hidden resolution, or player-caused loss pays nothing.
export function recordBattleLoss(world,ship,ownerId){
  const clash=world.clash;
  if(!clash||clash.phase!=='live'||clash.authored||ship.missionEntity||ship.departed||
    ship.kind!=='freighter'||!(ship.hull<=0)||world.pilots.has(ownerId))return;
  const scene=routeScene(clash.row);
  if(!scene?.cargo)return;
  const region=worldRegions.get(world),graph=region?.missionGraph;
  if(!graph||region.trainingReplay)return;
  const waves=world.fleetWaves.filter(wave=>clash.waveIds.includes(wave.id));
  const merchant=waves.find(wave=>wave.faction===scene.b);
  const attackers=waves.find(wave=>wave.faction===scene.a);
  if(!merchant?.members.includes(ship)||!attackers?.members.some(craft=>craft.id===ownerId))return;
  const participantSources=new Set(attackers.members.map(craft=>craft.id));
  if(Object.keys(ship.damageBy??{}).some(id=>!participantSources.has(id)))return;
  if(!recoveryWitness(world,ship))return;
  const id=battleKey(world,clash);
  if(scene.passengers){
    launchPassengerPod(world,ship,id);
    return;
  }
  const previous=activeLocalEffects(graph).find(row=>row.incident?.id===id);
  if(previous?.type==='price')return;
  const commodityId=merchantCargo[clash.row]??'machine-spares',commodityName=goods.goods[commodityId].name;
  const headline=ship.name+' lost';
  const body='Traffic control confirmed the loss of the '+ship.name+'.';
  if(!activeIncidentRelief(graph,world.systemId,commodityId)){
    const premium=.12,relief={total:4,remaining:4,premium};
    const effect=recordIncidentEffect(graph,world.systemId,{id,headline,
      body:body+' Replacement order: four lots of '+commodityName.toLowerCase()+'.'},
      {type:'price',commodityId,commodityName,multiplier:1+premium,relief},{refine:true});
    effect.incident.body+=' '+incidentPriceReport(graph,world,effect);
  }else if(!previous||previous.level===0){
    recordIncidentEffect(graph,world.systemId,{id,headline,body},neutralReport,{refine:true});
  }
  // The canister drifted clear of the reactor blast radius. It uses the same
  // one-time inventory and range checks as other loose supplies.
  addEncounterRecovery(world,ship,id+'-cache',position=>salvageCache({
    id:id+'-cache',name:ship.name+' cargo canister',position,cargo:[{commodityId,quantity:1}],ownerId:recoveryPool
  }));
}
