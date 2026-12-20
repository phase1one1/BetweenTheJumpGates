// Flight-only radio traffic. No new hulls, cargo, standing rewards or saved orders.
import {standingOf,thresholds} from './faction-standing.mjs';
import {hostilityReason,systemNavy,navyName,SENSOR_RANGE_MAX} from './npc-engagement.mjs';
import {factionAlertApplies} from './faction-alert.mjs';
import {fleetFits} from './fleet-roster.mjs';
import {neutralSystems} from './faction-war.mjs';
import {pilotHeld} from './scene-hold.mjs';
import {inProtectedSpace} from './navy-carriers.mjs';
import {ammunition,resolvePilotLoadoutSafe} from './flight-content.mjs';
import {contactSpeedLimit} from './jump-timing.mjs';
import {mountMagazine,setMountMagazine} from './mount-controls.mjs';
import {duelOpponent} from './pilot-duels.mjs';
import {worldRegions} from './world-region.mjs';
import {TICK_HZ} from './tick-rate.mjs';
import {followupBlocked} from './encounter-followup.mjs';
import {FIELD_REPAIR_RATE,repairPrice,structureDamaged} from './repair-price.mjs';

const dispatches=new WeakMap(),quotes=new WeakMap(),restock=new WeakMap(),cooldowns=new WeakMap(),notices=new WeakMap();
export const activeOrders=new WeakMap();
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const priority=thresholds.distinguished??90;
const escortSeconds=180,responseSeconds=90;
const followupSeconds=35;
const pilotKey=pilot=>pilot.legalId||pilot.id;
const retryAt=(world,pilot)=>cooldowns.get(world)?.get(pilotKey(pilot))??0;
// A short reconnect can change the session id and account object. Keep the
// retry time against the live seat in this system, bounded even under churn.
function delay(world,pilot,seconds){
  if(!cooldowns.has(world))cooldowns.set(world,new Map());
  const times=cooldowns.get(world);
  for(const [id,until] of times)if(until<=world.tick)times.delete(id);
  if(times.size>=32)times.delete(times.keys().next().value);
  times.set(pilotKey(pilot),Math.max(retryAt(world,pilot),world.tick+seconds*TICK_HZ));
}
export function patrolCooling(world,pilot){return retryAt(world,pilot)>world.tick;}
let serial=0;
export const available=craft=>craft.hull>0 && !craft.destroyed && !craft.disabled && !craft.retreating &&
  !craft.withdrawal && !craft.inTransit && !craft.departed;
const local=(wave,navy)=>wave.standing&&!wave.retired&&wave.clashId===undefined&&wave.faction===navy;
export function patrolCandidate(world,wave,craft,foe){
  return available(craft)&&!craft.aggressor&&!craft.assistTarget&&craft.carrierSlot===undefined&&!craft.visitorOf&&
    !craft.missionEntity&&fleetFits[craft.hullId]?.weapon&&(!craft.npcTarget||craft.npcTarget===foe?.id)&&
    !inProtectedSpace(world,craft)&&(wave.members[0]!==craft||wave.members.length===1);
}
function contact(world,navy,{kind,id}){
  if(kind==='port')return world.sites.some(s=>s.kind==='port'&&s.id===id&&!s.destroyed);
  if(kind!=='traffic')return false;
  const radio=c=>c.id===id&&available(c)&&!c.missionEntity&&!c.bountyContract&&!c.frontierRole&&
    c.kind!=='freighter'&&c.kind!=='raider'&&c.legalRole!=='pirate'&&c.legalRole!=='smuggler'&&fleetFits[c.hullId]?.weapon;
  const ordinary=c=>(c.fleetFaction??c.faction)===navy&&radio(c);
  return world.fleetWaves?.some(w=>w.faction===navy&&!w.retired&&w.clashId===undefined&&w.members.some(radio))||
    world.traffic?.some(ordinary)||world.ambientTraffic?.some(ordinary);
}
function blocked(world,pilot,navy){
  const online=worldRegions.get(world)?.missionOnline;
  if(world.pilots.get(pilot.id)!==pilot||online&&!online.has(pilot.legalId||pilot.id)||
    pilot.docked||pilot.jump||pilot.cloaked||pilot.disabled||pilot.hull<=0||pilot.trainingRecoverySeconds>0)return 'Contact lost.';
  if(world.tradeRestricted||world.dockingClosed||world.combatSpace||pilotHeld(world,pilot)||pilot.psiHoldSeconds>0||
    duelOpponent(pilot))return 'Standing orders prevent assistance.';
  if(factionAlertApplies(world,navy,pilot)||hostilityReason(world,navy,pilot.account)||
    (pilot.account.localHeat?.[world.systemId]??0)>=2)return 'Resolve the local alert or conflict first.';
}
export function canRecallPatrol(world,pilot,navy){
  return !dispatchFor(world,pilot)&&!patrolCooling(world,pilot)&&!blocked(world,pilot,navy);
}
function scan(world,pilot){
  let raiders=0,combat=pilot.shieldDelay>0||pilot.input?.fire||pilot.input?.kinetic;
  const inspect=c=>{
    if(!available(c))return;
    if(c.aggressor===pilot.id&&!c.npcTarget)combat=true;
    if(!c.missionEntity&&!c.bountyContract&&!c.cloaked&&!c.darkContact&&
      (c.kind==='raider'||c.legalRole==='pirate'||c.fleetFaction==='outlaw'))raiders++;
  };
  for(const group of [world.raiders,world.traffic,world.ambientTraffic])group?.forEach(inspect);
  for(const wave of world.fleetWaves??[])wave.members.forEach(inspect);
  return {raiders,combat};
}
function responders(world,pilot,navy){
  const busy=new Set();
  for(const [ship,order] of activeOrders.get(world)??[])if(order.pilot!==pilot)busy.add(ship);
  for(const job of dispatches.get(world)?.values()??[])for(const ship of job.ships)busy.add(ship);
  const ships=[];
  for(const wave of world.fleetWaves??[])if(local(wave,navy))for(const c of wave.members){
    if(!busy.has(c)&&patrolCandidate(world,wave,c))ships.push(c);
  }
  return ships.sort((a,b)=>distance(a,pilot)-distance(b,pilot));
}

// One field kit per escort, replenished after two minutes. A supply drop fits
// one actual secondary magazine. A pilot never pays for rounds that don't fit.
function kit(pilot,service){
  if(service==='repair'){
    if(structureDamaged(pilot))
      return {price:repairPrice(pilot,FIELD_REPAIR_RATE),label:'Repair hull, armor & drive'};
  }else if(service==='supply'){
    const fit=resolvePilotLoadoutSafe(pilot);
    for(const gun of fit?.weaponGroups.secondary??[]){
      const ammo=ammunition[gun.ammo];
      if(!ammo)continue;
      const held=mountMagazine(pilot,fit,gun),count=Math.min(6,gun.rounds-held);
      if(!Number.isSafeInteger(count)||count<1)continue;
      const price=15+count*ammo.price;
      if(Number.isSafeInteger(price)&&price>0)return {price,count,gun,fit,held,label:'Resupply '+count+' × '+ammo.name};
    }
  }
}
const stocked=(world,c)=>(restock.get(c)??0)<=world.tick;
const funded=(pilot,price)=>Number.isSafeInteger(pilot.account.credits)&&pilot.account.credits>=price;
function options(world,pilot,navy){
  const score=standingOf(pilot.account,navy),job=dispatches.get(world)?.get(pilot);
  const choices=[],result={choices};
  if(job){
    result.line=job.ships[0].name+' on call · '+Math.ceil((job.until-world.tick)/TICK_HZ)+' s left.';
    choices.push({service:'release',label:'Release patrol',job});
    return result;
  }
  const why=blocked(world,pilot,navy);
  if(why)return {choices,line:why};
  const {raiders,combat}=scan(world,pilot),ships=responders(world,pilot,navy);
  const report=raiders+' outlaw contact'+(raiders===1?'':'s')+'. '+ships.length+' patrol ship'+(ships.length===1?'':'s')+' free.';
  const wait=Math.ceil((retryAt(world,pilot)-world.tick)/TICK_HZ);
  const denied=inProtectedSpace(world,pilot)?'Leave port or gate protection for dispatch.':(score<thresholds.trusted?'Dispatch requires +40.':wait>0?'Next call in '+wait+' s.':
    !ships.length?'No patrol available.':null);
  if(denied)return {choices,line:report+' '+denied};
  const count=score>=priority?Math.min(2,ships.length):1;
  choices.push({service:'defend',label:'Defense · '+responseSeconds+' s',ships:ships.slice(0,count)});
  if(score>=thresholds.ally&&world.gate)choices.push({service:'escort',label:'Gate escort · '+escortSeconds/60+' min',ships:ships.slice(0,count)});
  const carrier=ships.find(c=>stocked(world,c));
  let note=combat?'Service suspended in combat.':!carrier?'Field kits depleted.':'';
  if(!note)for(const service of ['repair','supply']){
    const item=kit(pilot,service);
    if(item)choices.push({service,label:item.label+' · '+item.price+' cr',price:item.price,
      disabled:!funded(pilot,item.price),ships:[carrier]});
  }
  if(choices.some(c=>c.price))note='Pay on arrival.';
  else if(!note)note='No repairs or ammunition needed.';
  return {choices,line:report+(count===2?' Two ships for cover.':'')+(note?' '+note:'')};
}

// Piggyback on a normal hail. A quote belongs to this pilot, ship, system
// and contact. The price, loadout, stock and available ships are checked again.
export function patrolOffer(world,pilot,order){
  const navy=systemNavy(world);
  if(!navy||neutralSystems.has(world.systemId)||standingOf(pilot.account,navy)<thresholds.friendly||
    !contact(world,navy,order))return;
  const {kind,id}=order,{line,choices}=options(world,pilot,navy),token=++serial;
  quotes.set(pilot,{world,navy,kind,id,token,choices,generation:pilot.account.shipGeneration,until:world.tick+30*TICK_HZ});
  return {kind,id,token,name:navyName(navy),line,choices:choices.map(({service,label,disabled})=>({service,label,disabled}))};
}

export function requestPatrol(world,pilot,order){
  const q=quotes.get(pilot);
  if(!q||order.token!==q.token||order.kind!==q.kind||order.id!==q.id)return;
  quotes.delete(pilot);
  const reply=line=>({name:navyName(q.navy),line});
  const stale=()=>reply('Terms changed. Hail again for current availability.');
  const offer=q.choices.find(c=>c.service===order.service);
  if(!offer||q.world!==world||world.tick>=q.until||q.generation!==pilot.account.shipGeneration||
    !contact(world,q.navy,q)||systemNavy(world)!==q.navy||standingOf(pilot.account,q.navy)<thresholds.friendly)return stale();
  const menu=options(world,pilot,q.navy),choice=menu.choices.find(c=>c.service===offer.service);
  if(!choice)return reply(menu.line+' Hail again.');
  if(choice.label!==offer.label||choice.job!==offer.job)return stale();
  if(choice.disabled)return reply('Insufficient credits. No ship dispatched.');
  if(choice.service==='release'){
    dispatches.get(world).delete(pilot);
    delay(world,pilot,30);
    return reply('Patrol released. No charge.');
  }
  if(!dispatches.has(world))dispatches.set(world,new Map());
  const escort=choice.service==='escort',duration=escort?escortSeconds:responseSeconds;
  const job={...choice,pilot,navy:q.navy,gate:world.gate,generation:q.generation,until:world.tick+duration*TICK_HZ,kind:q.kind,id:q.id};
  dispatches.get(world).set(pilot,job);
  delay(world,pilot,responseSeconds);
  const detail=choice.price?'Slow to '+contactSpeedLimit+' m/s in clear space. '+choice.price+' cr on arrival.':
    escort?'Following you to the gate.':'Covering you against outlaws.';
  return {...reply(job.ships[0].name+(job.ships.length===2?' and wingmate':'')+' inbound. '+detail+' Up to '+duration+' s.'),
    patrol:patrolOffer(world,pilot,q)};
}

function finish(world,job,line){
  dispatches.get(world).delete(job.pilot);
  delay(world,job.pilot,30);
  if(job.threat||world.pilots.get(job.pilot.id)!==job.pilot)return;
  notices.set(job.pilot,{name:navyName(job.navy),line,patrolResult:job.kind+':'+job.id});
  if(!job.pilot.account.lawNotice)job.pilot.account.lawNotice=line;
}
export function takePatrolNotice(pilot){
  const notice=notices.get(pilot);
  if(notice)notices.delete(pilot);
  return notice;
}
export function planDispatches(world,attacker){
  const jobs=dispatches.get(world);
  if(!jobs?.size)return;
  const orders=new Map(),navy=systemNavy(world);
  for(const job of jobs.values()){
    const {pilot,service,threat}=job,score=standingOf(pilot.account,navy);
    const minimum=threat?thresholds.suspicious+1:service==='escort'?thresholds.ally:thresholds.trusted;
    const why=blocked(world,pilot,navy)||(inProtectedSpace(world,pilot)?'Protected space reached.':null);
    if(why||world.tick>=job.until||navy!==job.navy||score<minimum||
      pilot.account.shipGeneration!==job.generation||threat&&followupBlocked(world,pilot)){
      finish(world,job,'Patrol released. '+(why??(world.tick>=job.until?'Time limit reached.':'Orders changed.')));
      continue;
    }
    const foe=attacker(world,pilot,SENSOR_RANGE_MAX,threat);
    if(threat&&!foe){finish(world,job,'Threat cleared.');continue;}
    job.ships=job.ships.filter(c=>world.fleetWaves.some(w=>local(w,navy)&&w.members.includes(c)&&
      patrolCandidate(world,w,c,c.npcTarget===job.foe?.id?job.foe:foe))).slice(0,!threat&&score>=priority?2:1);
    job.foe=foe;
    if(!job.ships.length){finish(world,job,'Patrol diverted. No charge.');continue;}
    job.ships.forEach((craft,index)=>orders.set(craft,{mode:service,pilot,navy,foe,job,index}));
  }
  return orders;
}
export function dispatchFor(world,pilot){return dispatches.get(world)?.get(pilot);}

export function commitReinforcement(world,craft,{pilot,foe,navy,threat}){
  if(!dispatches.has(world))dispatches.set(world,new Map());
  dispatches.get(world).set(pilot,{pilot,foe,navy,threat,service:'defend',ships:[craft],
    generation:pilot.account.shipGeneration,until:world.tick+followupSeconds*TICK_HZ});
  delay(world,pilot,responseSeconds);
}

// Called only after war and mission targeting have had first refusal.
export function deliverKit(world,craft,{job,foe}){
  const {pilot,service,price}=job;
  if(!price||foe||!(distance(craft,pilot)<=390)||!(pilot.speed<=contactSpeedLimit)||scan(world,pilot).combat)return;
  const item=kit(pilot,service);
  if(!stocked(world,craft)||!funded(pilot,price)||item?.price!==price||job.label!==item.label+' · '+price+' cr'){
    finish(world,job,'Service unavailable or terms changed. No charge.');
    return;
  }
  if(service==='repair'){
    pilot.hull=pilot.maxHull;pilot.armor=pilot.maxArmor;
    delete pilot.driveDamaged;delete pilot.hullScars;
    if(pilot.damageLog)pilot.damageLog.length=0;
  }else setMountMagazine(pilot,item.fit,item.gun,item.held+item.count);
  pilot.account.credits-=price;
  restock.set(craft,world.tick+120*TICK_HZ);
  pilot.account.receipt=job.label+' paid. Patrol released.';
  finish(world,job,pilot.account.receipt);
}
