// A deployed complement lives in its carrier's wave. Only physically recovered
// fighters free a slot. Regular escorts and untracked fighters in old saves
// continue on their original routes.
import {deckFor,tickDeck,launchNext,recoverFighter,loseFighter,approachBay,beginLaunch,clearBay} from './carrier-deck.mjs';
import {fleetFits,member,npcShipCount,effectiveTime,charterRandom} from './fleet-roster.mjs';
import {crewShip} from './npc-pilots.mjs';
import {commissionCaptain} from './npc-captains.mjs';
import trafficRules from '../../content/systems/npc-traffic.json' with {type:'json'};
import {shipBudgetFor} from './traffic-profile.mjs';
import {vortexSeconds} from './jump-timing.mjs';
import {battleTheatre} from './battle-theatres.mjs';

const mobile=craft=>craft && !craft.destroyed && !craft.disabled && craft.hull>0 && !craft.departed;
const returning=craft=>craft.retreating || craft.withdrawal;
const recallLimit=90;
export const inProtectedSpace=(world,craft)=>craft.docked || craft.jump || craft.trainingRecoverySeconds>0 ||
  world.sites.some(site=>(site.kind==='port' || site.kind==='gate') && Math.hypot(site.x-craft.x,site.y-craft.y,site.z-craft.z)<=site.radius+70);

function launch(world,wave,carrier,targets){
  if(!mobile(carrier)||returning(carrier)||carrier.inTransit||carrier.carrierDeck?.recalling||carrier.carrierDeck?.cooldown>0||
     wave.gatePhase||wave.waitingForGate||inProtectedSpace(world,carrier)||!targets.length||
     targets.some(peer=>!mobile(peer)||inProtectedSpace(world,peer)))return;
  const deck=deckFor(carrier);
  if(!deck?.slots.some(slot=>slot.state==='ready')||
    npcShipCount(world,{includeIncoming:!!battleTheatre(world)})>=shipBudgetFor(world.systemId,world.warLevel??0))return;
  const craft=launchNext(carrier,(index,point,hullId)=>{
    const serial=(deck.serial??0)+1;
    const id=carrier.id+'-complement-'+serial;
    if(wave.members.some(other=>other.id===id))return null;
    deck.serial=serial;
    const fighter=member(id,hullId,carrier.name+' '+(index===0?'escort':'wing')+' '+(index+1));
    const target=targets[index%targets.length],playerTargets=targets.filter(peer=>peer.account);
    Object.assign(fighter,{
      launchedComplement:true,fighterComplementIndex:index+1,fleetFaction:wave.faction,returningToRoute:true,
      routeDelay:carrier.routeDelay??0,aggressor:target.account?target.id:null,npcTarget:target.account?null:target.id,alertSeconds:28,
      ...(playerTargets.length && {defendingWing:playerTargets.map(peer=>peer.id)})});
    // Normal wave movement (including its crew initialization) is suspended until clear.
    crewShip(fighter,wave.faction);
    commissionCaptain(fighter,wave.standing?'civilian':trafficRules.contracts[wave.contractId??'patrol'].role,charterRandom(id),undefined,world.systemId);
    return beginLaunch(carrier,fighter,point);
  },world);
  if(!craft)return;
  carrier.fighterComplementLaunched=true;
  carrier.fighterComplementCount=deck.slots.filter(slot=>slot.state==='flying').length;
  wave.members.push(craft);
}

export function launchCapitalFighters(world,wave,targets){
  for(const carrier of wave.members)if(fleetFits[carrier.hullId]?.fighterComplement)launch(world,wave,carrier,targets);
}

function standDown(craft){
  craft.aggressor=null;craft.npcTarget=null;craft.alertSeconds=0;craft.defendingWing=null;craft.assistTarget=null;
}

// A fighter that cannot make its rendezvous escapes independently. This
// expends the slot, as does a disabled fighter that may become a prize.
function divert(craft){
  if(!mobile(craft))return;
  standDown(craft);
  delete craft.carrierRecallSeconds;
  craft.retreating=true;
}

// Run before normal route movement. Ships in 'handled' have already flown
// this frame. A withdrawing carrier waits clear of the gate queue.
export function stepNavyCarriers(world,wave,dt,targetById,departing){
  const handled=new Set(),landed=new Set();
  for(const [i,carrier] of wave.members.entries()){
    if(!fleetFits[carrier.hullId]?.fighterComplement)continue;
    const pilot=carrier.aggressor&&world.pilots.get(carrier.aggressor);
    const target=pilot||targetById.get(carrier.npcTarget);
    const leaving=departing||returning(carrier)||carrier.carrierDeck?.pendingGate||
      (carrier.visitorUntil!==undefined&&wave.clock+dt>=carrier.visitorUntil&&!target);
    const engaged=mobile(target)&&!inProtectedSpace(world,target)&&!inProtectedSpace(world,carrier);
    if(!carrier.carrierDeck&&(!engaged||leaving||!mobile(carrier)))continue;
    const deck=deckFor(carrier);
    tickDeck(carrier,dt);
    const canLand=mobile(carrier)&&!carrier.inTransit&&!carrier.crippled&&carrier.withdrawal!=='transit';
    deck.recalling=!!(leaving||!engaged||!canLand);
    for(const [index,slot] of deck.slots.entries()){
      if(slot.state!=='flying')continue;
      const fighter=wave.members.find(peer=>peer.id===slot.id&&peer.carrierId===carrier.id&&peer.carrierSlot===index);
      if(!mobile(fighter)||!canLand||fighter.carrierRecallSeconds>=recallLimit||fighter.withdrawal==='transit'){
        loseFighter(carrier,fighter??{id:slot.id,carrierId:carrier.id,carrierSlot:index});
        divert(fighter);
        continue;
      }
      if(!deck.recalling&&!returning(fighter)&&fighter.carrierRecallSeconds===undefined)continue;
      if(fighter.withdrawal==='approach')delete fighter.withdrawal;
      standDown(fighter);
      fighter.carrierRecallSeconds=(fighter.carrierRecallSeconds??0)+dt;
      handled.add(fighter);
      if(approachBay(world,carrier,fighter,dt)&&recoverFighter(carrier,fighter))landed.add(fighter);
    }
    carrier.fighterComplementCount=deck.slots.filter(slot=>slot.state==='flying').length;
    if(leaving&&canLand&&carrier.fighterComplementCount){
      if(carrier.withdrawal==='approach'){deck.pendingGate=true;delete carrier.withdrawal;}
      standDown(carrier);
      carrier.vx=carrier.vy=carrier.vz=0;
      carrier.returningToRoute=true;
      handled.add(carrier);
    }else if(deck.pendingGate){
      if(canLand)carrier.withdrawal='approach';
      delete deck.pendingGate;
    }
    if(!deck.recalling&&(wave.standing||effectiveTime(wave,i)>vortexSeconds)){
      const wing=pilot&&carrier.defendingWing?.map(id=>world.pilots.get(id)).filter(peer=>mobile(peer)&&!inProtectedSpace(world,peer));
      launch(world,wave,carrier,wing?.length?wing:[target]);
    }
  }
  // Standing waves can receive a replacement flagship. Its predecessor's
  // fighters cannot be adopted, or accumulate as permanent wave members.
  for(const craft of wave.members){
    if(craft.carrierSlot===undefined)continue;
    if(!wave.members.some(peer=>peer.id===craft.carrierId)){
      if(craft.destroyed)landed.add(craft);
      else divert(craft);
    }
    if(clearBay(craft,dt))handled.add(craft);
  }
  if(landed.size)wave.members=wave.members.filter(craft=>!landed.has(craft));
  return handled;
}
