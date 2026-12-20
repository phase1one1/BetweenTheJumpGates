// Standing patrols lend hulls they already have. One temporary assignment per
// pilot, released on departure, a change of allegiance or loss of contact.
import {thresholds,standingOf} from './faction-standing.mjs';
import {hostilityReason,systemNavy,SENSOR_RANGE_MIN,SENSOR_RANGE_MAX} from './npc-engagement.mjs';
import {factionAlertApplies} from './faction-alert.mjs';
import {activeOrders,available,patrolCandidate,planDispatches,dispatchFor,patrolCooling,deliverKit,canRecallPatrol,commitReinforcement} from './patrol-dispatch.mjs';
import {neutralSystems} from './faction-war.mjs';
import {pilotHeld} from './scene-hold.mjs';
import {inProtectedSpace} from './navy-carriers.mjs';
import {TICK_HZ} from './tick-rate.mjs';
import {acknowledgeFollowup,availableFollowup,encounterThreat,followupThreat} from './encounter-followup.mjs';

const visits=new WeakMap();
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

// Only an actual attack by an outlaw warrants intervention. Contract targets,
// scripted fights, other pilots, customs and lawful pursuers keep their rules.
function attacker(world,pilot,reach,threat){
  let target;
  function consider(craft){
    if(craft.aggressor!==pilot.id || craft.npcTarget || craft.missionEntity || craft.bountyContract ||
      !(craft.kind==='raider'||craft.legalRole==='pirate'||craft.fleetFaction==='outlaw') ||
      !available(craft) || inProtectedSpace(world,craft) ||
      threat&&(encounterThreat(craft)!==threat||craft.cloaked||craft.darkContact||craft.provokedBy===pilot.id))return;
    const gap=distance(craft,pilot);
    if(gap<reach){target=craft;reach=gap;}
  }
  for(const craft of world.raiders??[])consider(craft);
  for(const craft of world.traffic??[])consider(craft);
  for(const craft of world.ambientTraffic??[])consider(craft);
  for(const wave of world.fleetWaves)if(wave.faction==='outlaw' && wave.clashId===undefined)
    for(const craft of wave.members)consider(craft);
  return target;
}

// Called before rival selection. Commit only as a fallback after war and
// mission orders, so the NPC's existing reaction timer survives between ticks.
export function planPatrolResponse(world){
  activeOrders.delete(world);
  let orders=planDispatches(world,attacker);
  if(!world.pilots?.size || world.tradeRestricted || world.dockingClosed || neutralSystems.has(world.systemId))return;
  let navy;
  for(const pilot of world.pilots.values()){
    if(!pilot.account?.missionStanding || pilot.docked || pilot.jump || pilot.disabled || pilot.cloaked ||
      pilot.trainingRecoverySeconds>0 || pilotHeld(world,pilot))continue;
    navy??=systemNavy(world);
    if(!navy)return;
    const value=standingOf(pilot.account,navy);
    if(value<=thresholds.enemy || inProtectedSpace(world,pilot) || factionAlertApplies(world,navy,pilot))continue;
    const contact=value>thresholds.suspicious&&availableFollowup(world,pilot,navy);
    const recall=contact&&canRecallPatrol(world,pilot,navy);
    if(!recall&&value>thresholds.suspicious&&value<thresholds.trusted)continue;
    const challenge=value<=thresholds.hostile;
    if(value<0 && (pilot.account.missionSide?.faction===navy || !challenge && pilot.account.contractSide?.faction===navy))continue;
    if(!challenge && hostilityReason(world,navy,pilot.account))continue;
    const ally=value>=thresholds.ally;
    const reach=challenge?SENSOR_RANGE_MAX+900:ally||recall?SENSOR_RANGE_MAX:SENSOR_RANGE_MIN;
    const job=dispatchFor(world,pilot);
    const foe=job?job.foe:recall||value>=thresholds.trusted?attacker(world,pilot,reach):undefined;
    const threat=recall&&followupThreat(pilot,contact,foe);
    if(!threat&&value>thresholds.suspicious&&value<thresholds.trusted)continue;
    // Allies can still get a second local defender if their escort is alone.
    if(job&&(!foe||!ally||job.ships.length>1))continue;
    if(!foe && value>0 && (!ally||patrolCooling(world,pilot)))continue;
    const mode=foe?'defend':ally?'escort':challenge?'challenge':'watch';
    const tick=world.tick??0,previous=visits.get(pilot);
    const visit=previous?.world===world && previous.navy===navy && previous.mode===mode?previous:null;
    if(!foe && visit && tick>=visit.until && tick<visit.retry)continue;
    // Keep only the nearest one or two. No array or sort per pilot per tick.
    let first,second,nearest=reach,next=reach;
    for(const wave of world.fleetWaves){
      if(!wave.standing || wave.clashId!==undefined || wave.retired || wave.faction!==navy)continue;
      for(const craft of wave.members){
        if(orders?.has(craft)||!patrolCandidate(world,wave,craft,foe))continue;
        const gap=distance(craft,pilot);
        if(gap>=next || (foe && distance(craft,foe)>=reach))continue;
        if(gap<nearest){second=first;next=nearest;first=craft;nearest=gap;}
        else {second=craft;next=gap;}
      }
    }
    if(!first)continue;
    const order={mode,pilot,foe,navy,visit};
    (orders??=new Map()).set(first,threat?{...order,contact,threat}:order);
    if(foe&&ally&&!job&&second)orders.set(second,order);
  }
  return orders;
}

const messages={
  defend:'Patrol responding to the raider attack.',
  escort:'Patrol escort for 30 seconds. Stay in range.',
  watch:'Patrol checking your transponder. Hold fire.',
  challenge:'Patrol interception. Turn away or expect hostile fire.'
};
export function commitPatrolOrder(world,craft,order){
  const tick=world.tick??0;
  let current=activeOrders.get(world);
  if(!current)activeOrders.set(world,current=new Map());
  current.set(craft,order);
  if(order.job)return deliverKit(world,craft,order);
  if(order.threat){
    commitReinforcement(world,craft,order);
    acknowledgeFollowup(world,order.pilot,craft,order.contact,order.threat);
    return;
  }
  const {pilot,mode,navy,visit}=order;
  if(visit&&tick<visit.retry)return;
  order.visit={world,navy,mode,until:tick+(mode==='escort'?30:12)*TICK_HZ,retry:tick+90*TICK_HZ};
  visits.set(pilot,order.visit);
  if(!pilot.account.lawNotice)pilot.account.lawNotice=craft.name+' · '+messages[mode];
}
export function patrolOrder(world,craft){
  return craft.aggressor?null:activeOrders.get(world)?.get(craft);
}

export function patrolPose({mode,pilot,job,index}){
  if(job&&mode==='escort'){
    // Screen the route ahead and to one side of the pilot, up to gate protection.
    const dx=job.gate.x-pilot.x,dz=job.gate.z-pilot.z,d=Math.hypot(dx,dz)||1;
    const wing=index?-240:240;
    return {x:pilot.x+(dx*260+dz*wing)/d,y:pilot.y+120,z:pilot.z+(dz*260-dx*wing)/d,yaw:Math.atan2(dx,dz),pitch:0};
  }
  const yaw=pilot.yaw??0,c=Math.cos(yaw),s=Math.sin(yaw);
  const trail=mode==='watch'?540:220;
  const wing=index?-trail:trail;
  return {x:pilot.x+wing*c-trail*s,y:pilot.y+120,z:pilot.z-trail*c-wing*s,yaw,pitch:0};
}
