// Faction consequences P6: Psi Corps heat in flight and at the port (contract Section 7). World wiring over psi-heat.mjs:
// the per-tick pursuit driver, the assault hook, the docking denial, port inspections, and the hail and deal handlers.
// Every random draw comes from an injected `random` or a stream seeded from (pilot key, year, a stored counter).
import psiData from '../../content/consequences/psi.json' with {type:'json'};
import {peekAccountConsequences,contactById,psiPresence} from './consequences.mjs';
import {launchPsiWing} from './bounty-hunters.mjs';
import {chanceQuiet} from './story-quiet.mjs';
import {
  psiRecord,psiTierOf,psiHeatOf,seededRandom,syncPsiYear,updatePsiHiding,accruePsiCarry,recordPsiAssault,splashPsiHeat,psiRefuseScan,
  psiHuntChance,highestHeatPilot,psiDockingDenied,denialText,rollPsiInspection,recordPsiInspection,psiSafeHarbour,earthHeld,
  psiBribe,psiFavour,favourTerms,psiComplianceDeal,complianceDeals,settlePsiFine,psiFine,bribeTerms,originalAdaptationLabel,
  psiPrincipal,psiCopName,psiLiaisonContactId,psiContext,psiServiceMultiplier,psiHoldNotice,takeRoadBerth,
} from './psi-heat.mjs';
import {roadTrust,ROAD_WARNS} from './hidden-road.mjs';
import {simNow} from './sim-random.mjs';
import {goodNews} from './law-notice.mjs';
import {TICK_HZ} from './tick-rate.mjs';

export const flaggedMissionIds=Object.freeze([...psiData.flaggedMissionIds]);
const keyOf=pilot=>pilot.legalId||pilot.id;
const inFlight=pilot=>!pilot.docked&&!pilot.jump&&!pilot.disabled&&!pilot.trainingRecoverySeconds;
const hunterAlive=ship=>ship.psiCorps&&!ship.destroyed&&!ship.disabled&&!ship.withdrawal;
export const psiShips=world=>(world.raiders??[]).filter(ship=>ship.psiCorps);
const activeHunters=world=>psiShips(world).filter(ship=>!ship.psiCop&&hunterAlive(ship));
const activeCop=world=>psiShips(world).find(ship=>ship.psiCop&&hunterAlive(ship));

// A flagged lot: the pilot's active mission cargo is contraband from one of the registered telepath missions.
export function flaggedCargo(graph,account){
  const lot=account?.missionCargo;
  if(!lot?.contraband||!lot.runId)return null;
  const run=graph?.runs?.find(entry=>entry.id===lot.runId);
  return run&&run.stage==='active'&&flaggedMissionIds.includes(run.definitionId)?{runId:run.id,lot}:null;
}
export const carriesFlagged=(graph,account)=>!!flaggedCargo(graph,account);

// ---------- assault ----------
// Called from reactToAttack for every hit on a ship. +8 raw per Psi Corps ship, capped per encounter; wingmates in the same
// flight who did not fire take 25% of the raw source (never above tier 2). A wingmate who fires first is a source in their own right.
export function notePsiAssault(world,craft,pilot){
  if(!craft?.psiCorps||!pilot?.account)return null;
  const ctx=psiContext(world);if(!ctx)return null;
  const result=recordPsiAssault(pilot.account,{encounterId:craft.bountyContract??craft.id,shipId:craft.id,key:keyOf(pilot),systemId:ctx.systemId,year:ctx.year,flags:ctx.flags});
  if(result.raw>0&&result.applied!==undefined&&!result.repeat&&!result.capped){
    for(const wing of world.pilots.values()){
      if(wing===pilot||!wing.account||wing.docked||wing.jump)continue;
      if(Math.hypot(wing.x-pilot.x,wing.y-pilot.y,wing.z-pilot.z)>3000)continue;
      splashPsiHeat(wing.account,result.raw,{systemId:ctx.systemId,year:ctx.year,flags:ctx.flags});
    }
  }
  return result;
}

// ---------- docking ----------
// Personal denial at Earth-held ports for a pilot at tier 3 or more (never a world closure). The pilot's own record only:
// another pilot's heat cannot deny a wingmate. Returns true when the dock must be refused.
export function psiDockDenied(world,pilot){
  const ctx=psiContext(world);if(!ctx||!pilot?.account?.consequences?.psi)return false;
  syncPsiYear(pilot.account,ctx);
  const result=psiDockingDenied(pilot.account,ctx);
  if(!result.denied)return false;
  pilot.account.lawNotice=denialText(ctx.flags,result.fine);
  return true;
}
// After a successful dock at an Earth-held port: tier 1 and 2 manifest and passenger inspections, seeded per pilot and port.
// A flagged manifest is found at an inspection (+6 raw). The delay holds port services for a number of seconds.
export function psiOnDock(world,pilot,port){
  const ctx=psiContext(world);if(!ctx||!pilot?.account?.consequences?.psi)return null;
  if(takeRoadBerth(pilot.account,ctx))pilot.account.lawNotice=goodNews('People who hide telepaths have kept your ship off this port’s books. The Psi Corps loses sight of you for a while: its attention falls, and you are hiding. They can do this once a year.');
  const flagged=carriesFlagged(ctx.graph,pilot.account);
  const roll=rollPsiInspection(pilot.account,{pilotKey:keyOf(pilot),portId:port.id,systemId:ctx.systemId,year:ctx.year,flags:ctx.flags,flagged});
  if(!roll.inspected)return roll;
  const found=recordPsiInspection(pilot.account,flagged,{systemId:ctx.systemId,year:ctx.year,flags:ctx.flags});
  pilot.psiHoldSeconds=roll.delaySeconds;
  pilot.account.lawNotice='Psi Corps inspectors checked your manifest and passengers'+(flagged?' and flagged what they found':'')+'. Services resume in '+roll.delaySeconds+' s.';
  return {...roll,found};
}

// The hidden road warns a pilot it trusts (1 or more) before a Corps inspection. The draw of the next inspection is fixed until it happens
// (rollPsiInspection), so the warning is always right. One call for each draw; the call uses the slot of a settled word (mission-hails.mjs).
const ROAD_CALL_MS=20000;
export function roadWarning(world,pilot,ctx=psiContext(world)){
  const account=pilot.account;
  if(!ctx||!account?.consequences?.psi||roadTrust(account)<ROAD_WARNS)return null;
  const flagged=carriesFlagged(ctx.graph,account);
  const ports=world.sites.filter(site=>site.kind==='port'&&!site.destroyed)
    .map(site=>({site,roll:rollPsiInspection(account,{pilotKey:keyOf(pilot),portId:site.id,systemId:ctx.systemId,year:ctx.year,flags:ctx.flags,flagged})})).filter(row=>row.roll.inspected);
  if(!ports.length)return null;
  const id='road:'+ctx.systemId+':'+ctx.year+':'+ports[0].roll.counter+':'+(flagged?'cargo':'papers');
  if(pilot.roadWarned===id)return null;
  const now=simNow(world);
  if(pilot.wordHail?.expiresAt>now)return null;
  pilot.roadWarned=id;
  return pilot.wordHail={id,speaker:'Unnamed caller',systemId:ctx.systemId,expiresAt:now+ROAD_CALL_MS,
    text:'You helped one of ours, so listen. Psi Corps inspectors are waiting for your ship at '+ports.map(row=>row.site.name).join(' and ')+'. '+
      (flagged?'If they find who you are carrying, it will go on your file. Dock somewhere else.':'They will go through your papers and keep you standing about. You can dock somewhere else.')};
}

// ---------- per-tick driver ----------
function drawStream(rec,pilot,year,random){
  if(typeof random==='function')return random;
  rec.rolls=(rec.rolls??0)+1;
  return seededRandom('psi:'+keyOf(pilot)+':'+year+':'+rec.rolls);
}
export const huntRespiteSeconds=180;
export const huntCheckSeconds=45;
// Called from advanceAmbientTraffic after advanceBountyHunters. Moves nothing itself: ships are advanced by bounty-hunters.mjs.
export function advancePsiPursuit(world,dt,move,random){
  const ctx=psiContext(world);
  if(!ctx||!(dt>0))return;
  const {systemId,year,flags,graph}=ctx,presence=psiPresence(systemId,year,flags)??0,pilots=[...world.pilots.values()];
  for(const pilot of pilots){
    const account=pilot.account,lot=flaggedCargo(graph,account),flagged=!!lot;
    if(!account?.consequences?.psi&&!flagged)continue;
    syncPsiYear(account,ctx);
    updatePsiHiding(account,{systemId,docked:!!pilot.docked,year,flags});
    if(pilot.psiHoldSeconds>0)pilot.psiHoldSeconds=Math.max(0,pilot.psiHoldSeconds-dt);
    if(!inFlight(pilot))continue;
    if(lot)accruePsiCarry(account,{runId:lot.runId,dt,systemId,year,flags});
    if((world.tick??0)%TICK_HZ===0)roadWarning(world,pilot,ctx);// once a second is enough
  }
  // Cop upkeep: an unanswered courier that leaves while the pilot is still at tier 2 counts as an evaded scan.
  for(const ship of psiShips(world)){
    if(!ship.psiCop||!ship.withdrawal||ship.psiResolved||ship.psiEvaded)continue;
    const pilot=pilots.find(p=>keyOf(p)===ship.bountyTargetKey);
    ship.psiEvaded=true;
    if(pilot&&psiTierOf(pilot.account)===2)psiRefuseScan(pilot.account,ctx);
  }
  if(presence<=0)return;
  const flying=pilots.filter(pilot=>inFlight(pilot)&&!chanceQuiet(world,pilot));
  // Tier 2: one courier per rise into tier 2.
  for(const pilot of flying){
    const rec=pilot.account?.consequences?.psi&&psiRecord(pilot.account);if(!rec)continue;
    const tier=psiTierOf(pilot.account);
    if(tier===2&&!rec.hailed?.cop&&!activeCop(world)&&!activeHunters(world).length){
      (rec.hailed??={}).cop=true;
      launchPsiWing(world,pilot,drawStream(rec,pilot,year,random),{kind:'cop'});
    }
  }
  const leader=highestHeatPilot(flying,keyOf);
  if(!leader||activeHunters(world).length)return;
  const rec=psiRecord(leader.account),tier=psiTierOf(leader.account),stream=drawStream(rec,leader,year,random);
  // Tier 4: the principal hails first, once per rise into tier 4.
  if(tier>=4&&!rec.hailed?.principal){
    (rec.hailed??={}).principal=true;rec.huntClock=huntRespiteSeconds;
    launchPsiWing(world,leader,stream,{kind:'elite'});
    return;
  }
  rec.huntClock=(rec.huntClock??huntCheckSeconds)-dt;
  if(rec.huntClock>0)return;
  rec.huntClock=huntCheckSeconds;
  if(stream()>=psiHuntChance(tier,presence))return;
  launchPsiWing(world,leader,stream,{kind:tier>=4?'elite':'wing',principal:false});
  rec.huntClock=huntRespiteSeconds;
}

// ---------- hails and deals ----------
const reply=(name,line,extra={})=>({name,line,...extra});// no per-line adaptation label (spec 3.5, owner 2026-11-29)
function offers(account,graph,ctx,target){
  const rec=peekAccountConsequences(account).psi,tier=psiTierOf(account),list=[];
  if(target==='cop'&&tier===2){
    for(const [deal,terms] of Object.entries(complianceDeals))list.push({deal,label:terms.label+(terms.cost?' · '+terms.cost+' cr':''),...(terms.cost&&{price:terms.cost})});
  }
  if(target==='liaison'){
    if(tier>=1&&tier<=3&&bribeTerms[tier])list.push({deal:'bribe',label:'Offer a private payment · '+bribeTerms[tier].cost+' cr',price:bribeTerms[tier].cost});
    if(tier>=1&&tier<=3&&favourTerms(account).available)list.push({deal:'favour',label:'Ask for a favour',});
  }
  if((target==='liaison'||target==='wing')&&tier===3&&rec?.fineSettled!==true)list.push({deal:'fine',label:'Pay the fine · '+psiFine(rec?.heat)+' cr',price:psiFine(rec?.heat)});
  return list;
}
// Hailing a Psi Corps ship in flight (called from negotiateWithdrawal's caller for traffic contacts).
export function psiShipHail(world,pilot,ship){
  const ctx=psiContext(world);if(!ctx)return null;
  if(ship.inTransit)return reply(ship.name,'Gate interference. Do try again once we’re clear of the aperture.');
  const tier=psiTierOf(pilot.account),deal=id=>({kind:'traffic',id:ship.id,...id});
  if(ship.psiCop){
    if(tier!==2)return reply(ship.name,'I’m afraid your file has gone past a conversation, Captain. We’ll be leaving now.');
    const list=offers(pilot.account,ctx.graph,ctx,'cop').map(o=>deal(o));
    return reply(ship.name,'Captain. Your file is open, and I’d so much rather close it than send it upstairs. A levy, a scan, or something useful about the telepaths you meet. Any one will do.',{psiDeals:list});
  }
  if(ship.psiPrincipal)return reply(ship.name,'You know what this is. Hold position and open your hold to a scan. Money won’t reach this far, and neither will favours. Only the Corps can close an order like this one.');
  const list=offers(pilot.account,ctx.graph,ctx,'wing').map(o=>deal(o));
  if(tier>=4)return reply(ship.name,'This order came from well above us, Captain. Hold position, please.');
  return reply(ship.name,list.length?'Pay the fine and we’ll break off. Earth ports will dock you again. Your file, of course, stays exactly as it is.':'There’s nothing I can offer you. Hold still for the scan. It’s quicker that way.',list.length?{psiDeals:list}:{});
}
// Hailing the Corps liaison at an Earth-held port from open space (hail list entry psi:<portId>). `meetAt` is the name of the port where the
// liaison has an offer open for this pilot (mission-system.mjs openOfferBy): at tier 4 that is the one thing left to talk about.
export function psiLiaisonHail(world,pilot,portId,meetAt){
  const ctx=psiContext(world);if(!ctx)return null;
  const site=world.sites.find(entry=>entry.kind==='port'&&entry.id===portId);
  const tier=psiTierOf(pilot.account),contact=contactById(psiLiaisonContactId);
  if(!site||!earthHeld(ctx.systemId,ctx.year,ctx.flags)||psiSafeHarbour(ctx.systemId,ctx.flags)||tier<1||!contact)return null;
  const name='Corps liaison '+contact.name+' · '+site.name;
  const list=offers(pilot.account,ctx.graph,ctx,'liaison').map(o=>({kind:'port',id:'psi:'+portId,...o}));
  const line=tier>=4&&meetAt?'I can’t help you here, Captain. Come and see me at '+meetAt+'. They let everybody dock there, and we can put something in writing.':
    tier>=4?'I can’t help you now. Your file is out of my hands. If you’re near a safe harbour, I’d stay there.':
    tier===3?'There’s a pursuit order on you, and this dock is closed to you. A fine, or a quiet word with me. Don’t come in without one.':
    tier===2?'You’re on a watch list, and my inspectors are being slow with you on purpose. That can stop. There are ways.':
    'We’re reading your manifests and passenger lists rather closely here. I thought you should hear it from me.';
  return reply(name,line,list.length?{psiDeals:list}:{});
}

// Applies a deal in one step and rolls everything back if the checkpoint save fails (the same pattern as negotiateWithdrawal).
function transact(pilot,commit,apply){
  const snapshot={consequences:structuredClone(pilot.account.consequences),credits:pilot.account.credits,standing:structuredClone(pilot.account.missionStanding),receipt:pilot.account.receipt};
  const result=apply();
  if(result?.ok===false)return result;
  try{commit?.();}catch{
    pilot.account.consequences=snapshot.consequences;pilot.account.credits=snapshot.credits;
    if(snapshot.standing===undefined)delete pilot.account.missionStanding;else pilot.account.missionStanding=snapshot.standing;
    pilot.account.receipt=snapshot.receipt;
    return {ok:false,reason:'The arrangement could not be recorded. Nothing was paid.',rolledBack:true};
  }
  return result;
}
function standDown(world,pilot,wingsToo){
  for(const ship of psiShips(world)){
    if(ship.bountyTargetKey!==keyOf(pilot)||!hunterAlive(ship))continue;
    if(ship.psiCop){ship.psiResolved=true;}
    else if(!wingsToo)continue;
    Object.assign(ship,{withdrawal:'approach',gateOffset:0,aggressor:null,alertSeconds:0,status:'Corps order settled · returning to gate'});
  }
}
// order: {action:'psi-deal',kind:'traffic'|'port',id,deal}. Returns a comms message.
export function psiDealOrder(world,pilot,order,commit){
  const ctx=psiContext(world);if(!ctx||!pilot||pilot.docked||pilot.jump)return null;
  const key=keyOf(pilot),rctx={pilotKey:key,systemId:ctx.systemId,year:ctx.year,flags:ctx.flags};
  const isPort=order.kind==='port'&&typeof order.id==='string'&&order.id.startsWith('psi:');
  const ship=order.kind==='traffic'?psiShips(world).find(entry=>entry.id===order.id&&hunterAlive(entry)):null;
  if(!isPort&&!ship)return reply('Flight communications','That contact is no longer on this channel.');
  if(ship&&ship.bountyTargetKey!==key)return reply(ship.name,'Our order names someone else, Captain. Carry on.');
  const name=ship?.name??'Corps liaison';
  const result=transact(pilot,commit,()=>{
    switch(order.deal){
      case 'credits':case 'scan':case 'inform':
        if(!ship?.psiCop)return {ok:false,reason:'No such deal is on offer.'};
        return psiComplianceDeal(pilot.account,order.deal,{...rctx,flagged:carriesFlagged(ctx.graph,pilot.account)});
      case 'bribe':
        if(!isPort)return {ok:false,reason:'No such deal is on offer.'};
        return psiBribe(pilot.account,rctx);
      case 'favour':
        if(!isPort)return {ok:false,reason:'No such deal is on offer.'};
        return psiFavour(pilot.account,rctx);
      case 'fine':{
        const paid=settlePsiFine(pilot.account,rctx);
        return paid;
      }
      default:return {ok:false,reason:'Unknown deal.'};
    }
  });
  if(!result.ok)return reply(name,result.reason??'The arrangement is not available.');
  if(order.deal==='fine'){
    standDown(world,pilot,true);
    const rec=psiRecord(pilot.account);rec.huntClock=600;
    pilot.account.receipt='Psi Corps fine of '+result.fine+' cr paid. Docking at Earth-held ports is restored; your file stands.';
    return reply(name,'Fine received. Earth ports will dock you again, and we’ll break off. Your file stays open, naturally.');
  }
  if(order.deal==='bribe'){
    pilot.account.receipt='Private payment of '+result.cost+' cr made to the Corps liaison.';
    return reply(name,'Thank you. Your file will read a little more kindly for a while.'+(result.debt?' I may ask again. Do keep that in mind.':''));
  }
  if(order.deal==='favour'){pilot.account.receipt='The Corps liaison spent a favour on your file.';return reply(name,'Done. Please don’t make a habit of asking.');}
  if(ship?.psiCop){
    standDown(world,pilot,false);
    const lines={credits:'Levy received. Your file feels lighter already. Good day, Captain.',inform:'That’s very useful. We won’t forget it. Neither will the people you named.',scan:result.found?'The scan found what it found. It goes on your file.':'You scan clean. That goes on your file too.'};
    return reply(name,lines[order.deal]);
  }
  return reply(name,'Understood.');
}
export {psiPrincipal,psiCopName,psiContext,psiServiceMultiplier,psiHoldNotice};
