import {trafficContacts} from '../../packages/sim/flight-traffic.mjs';
import {distressView} from '../../packages/sim/distress-rescue.mjs';
import {frontierContactView} from '../../packages/sim/frontier-encounters.mjs';

export const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const unaffiliatedFactions=new Set(['outlaw','raider','pirate','smuggler','unknown','unidentified','unattributed']);
const civilFactions=new Set(['civilian','independent',...unaffiliatedFactions]);

export function isPirate(ship,wave){
  if(wave?.clashRow==='shipping-attack')return false;
  return ship.frontierRole==='raider' || ship.legalRole==='pirate' || ship.kind==='raider' || wave?.contractId==='piracy' ||
    wave?.clashRow==='commerce-raid' && wave.faction==='outlaw';
}

export function observationRoster(world){
  const waves=new Map();
  for(const wave of world.fleetWaves??[])for(const ship of wave.members)waves.set(ship.id,wave);
  return new Map(trafficContacts(world).filter(ship=>!ship.inTransit && !ship.darkContact)
    .map(ship=>[ship.id,{ship,wave:waves.get(ship.id)}]));
}

export function observeCombat(world,pilot,roster,previous,flags,fights){
  const observe=(effect,targetId,impact)=>{
    const attacker=roster.get(effect.ownerId)??(impact?previous.get(effect.ownerId):undefined);
    const defender=roster.get(targetId)??(impact?previous.get(targetId):undefined);
    if(!attacker || !defender || effect.ownerId===targetId || !(range(effect,pilot)<=4000) ||
      !(range(attacker.ship,pilot)<=4000) || !(range(defender.ship,pilot)<=4000))return;
    flags.conflict=true;
    const faction=({ship,wave})=>wave?.faction??ship.fleetFaction??ship.faction;
    const a=faction(attacker),b=faction(defender);
    const pirate=isPirate(attacker.ship,attacker.wave);
    const smuggler=defender.ship.legalRole==='smuggler' || defender.ship.frontierRole==='smuggler' || defender.wave?.contractId==='smuggling';
    const civilian=!isPirate(defender.ship,defender.wave) && !smuggler &&
      (['cargo','freighter'].includes(defender.ship.kind) || (defender.ship.legalRole==='civilian' && civilFactions.has(b)));
    const factionFight=!!a && !!b && a!==b && !civilFactions.has(a) && !civilFactions.has(b) &&
      !pirate && !isPirate(defender.ship,defender.wave);
    const unnamedThreat=unaffiliatedFactions.has(a) || unaffiliatedFactions.has(b) || !a || !b;
    if(factionFight)flags.factionCombat=true;
    if(pirate && civilian)flags.piratesVsCivilian=true;
    if(unnamedThreat && !pirate && !isPirate(defender.ship,defender.wave))flags.unattributedCombat=true;
    const participants=[a??'unaffiliated',b??'unaffiliated'].sort();
    const row=attacker.wave?.clashRow && attacker.wave.clashRow===defender.wave?.clashRow ? attacker.wave.clashRow : null;
    const key=JSON.stringify([participants,row]);
    if(!fights.has(key))fights.set(key,{participants,clashRow:row});
  };
  for(const shot of world.shots)observe(shot,shot.npcTrafficVictim??shot.victimId??shot.lockId,false);
  for(const impact of world.impacts)if(impact.tick===world.tick)observe(impact,impact.targetId,true);
}

export function observeOptional(world,pilot,flags){
  const event=world.frontierEncounter;
  if(!event || event.relaySystem)return;
  const warrant=event.type==='smuggling' && frontierContactView(world,pilot);
  const distress=event.type==='distress' && distressView(world,pilot)?.broadcast;
  if(warrant || distress)flags.optional=true;
  if(warrant)flags.customsWarrant=true;
  if(distress)flags.distressContact=true;
  if(distress && event.mode==='recovery')flags.optionalNoncombat=true;
}
