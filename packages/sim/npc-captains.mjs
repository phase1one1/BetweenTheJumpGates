import rules from '../../content/systems/npc-captains.json' with {type:'json'};
import {trafficSeed} from './npc-pilots.mjs';
import {opposingFactions} from './faction-war.mjs';
import {resolveSystemAuthority} from './system-authority.mjs';
import registry from '../../content/systems/public-2258.json' with {type:'json'};

export const captainTiers=rules.tiers;
/** The ladder, weakest first: green, standard, veteran, elite, champion (champion stays for named and rare captains). */
export const tierOrder=rules.tierOrder;
/** The label the target card shows for a crew tier ("Green crew" ... "Champion captain"). */
export const tierLabel=tier=>captainTiers[tier]?.label;
/** A tier moved `steps` along the mission ladder (green to elite), clamped; champion is never reached by stepping up, but a champion crew
 *  (raiders past the plateau, combat-rank-scaling.mjs) steps down from the top of the whole ladder and keeps its tier at 0 steps. */
export function stepTier(tier,steps){
  const ladder=tier==='champion'?tierOrder:tierOrder.slice(0,tierOrder.indexOf('elite')+1);
  return ladder[Math.max(0,Math.min(ladder.length-1,ladder.indexOf(tier)+steps))];
}

const trafficClass=new Map(registry.systems.map(system=>[system.id,system.traffic]));
function drawTier(ship,legalRole,random,systemId){
  const base=rules.weights[legalRole];
  const multiplier=rules.trafficChampionMultiplier[trafficClass.get(systemId)] ?? 1;
  const champion=Math.max(0,Math.min(base.standard+base.champion,base.champion*multiplier));
  const weights=Object.entries({...base,standard:base.standard+base.champion-champion,champion});
  // Older encounter generators have their own draw sequence. Derive a separate
  // crew draw from the encounter identity when they do not supply an RNG.
  const seed=trafficSeed(ship.id);
  const unit=random ? random() : ((Math.imul(seed^(seed>>>16),2654435761)>>>0)/2**32);
  let roll=unit*weights.reduce((sum,[,weight])=>sum+weight,0);
  return weights.find(([,weight])=>(roll-=weight)<0)?.[0] ?? 'standard';
}

export function commissionCaptain(ship,legalRole,random,assignedTier,systemId) {
  if(ship.captainTier || ship.championKey)return;
  const tier=assignedTier ?? drawTier(ship,legalRole,random,systemId);
  const spec=captainTiers[tier];
  const baseHull=ship.maxHull;
  for(const [field,capacity,factor] of [['hull','maxHull',spec.structure],['armor','maxArmor',spec.structure],['shield','maxShield',spec.shield]]){
    const before=ship[capacity];
    if(!Number.isFinite(before))continue;
    ship[capacity]=Math.round(before*factor);
    ship[field]=before>0?Math.round(ship[capacity]*ship[field]/before):0;
  }
  ship.legalRole=legalRole;
  ship.captainTier=tier;
  // A finite purse travels with the hull. Market transactions can change it later.
  ship.creditStock=(ship.creditStock ?? 8*Math.max(1,Math.ceil(baseHull/60)))+spec.creditBonus;
}

export function hostileNavy(world,craft) {
  const authority=resolveSystemAuthority(world.systemId,{year:world.campaignYear,belligerents:world.belligerents});
  const local=authority.occupation?.authority ?? world.profile?.culture ?? authority.nativeCulture;
  return ['escort','patrol'].includes(craft.kind) && craft.fleetFaction &&
    opposingFactions(world,local,craft.fleetFaction);
}

export function reportCivilianAssault(world,ship,pilot,deliberate=true) {
  if(!deliberate)return;// below the tolerance of npc-engagement.mjs deliberateAttack: a stray hit is not reported
  if(ship.missionOpenFire)return;// the mission leaves it to the pilot whether to fire on it (mission-effects.mjs openFire)
  const id=pilot.legalId || pilot.id;
  if(ship.bountyContract){
    if((ship.bountyTargetKey===id || ship.standingHunterFaction) && !ship.withdrawal)return;// a wingman may help against a grudge hunt
  }else if(ship.legalRole!=='civilian' || hostileNavy(world,ship))return;
  const reports=ship.reportedAttackers ?? [];
  if(reports.includes(id))return;
  ship.reportedAttackers=[...reports,id];
  const heat=pilot.account.localHeat ??= {};
  heat[world.systemId]=(heat[world.systemId] ?? 0)+1;
  pilot.account.lawNotice=ship.name+' reported your attack on a protected ship. Local heat '+heat[world.systemId]+'.';
}
