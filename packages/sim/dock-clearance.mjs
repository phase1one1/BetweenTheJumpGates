import {systemNavy,navyName} from './npc-engagement.mjs';
import {standingOf,thresholds} from './faction-standing.mjs';
import {worldRegions} from './world-region.mjs';
import {worldGraph} from './consequences.mjs';
import {isGeneratedMission} from './pull.mjs';
import {sceneOf} from './mission-offers.mjs';
import {psiContext,psiDockingDenied,denialText} from './psi-heat.mjs';
import {simRandom} from './sim-random.mjs';
import {TICK_HZ} from './tick-rate.mjs';

// Only the current authored leg grants access, and only to enrolled pilots.
function requiredBerth(world,pilot,portId){
  const matches=item=>item?.portId===portId&&item.systemId===world.systemId;
  const requires=item=>item&&!item.optional&&(matches(item)||item.objectives?.some(requires));
  return worldGraph(world)?.runs?.some(run=>{
    const def=run.definitionSnapshot;
    if(run.stage!=='active'||!def||isGeneratedMission(def)||!run.members?.some(m=>m.id===(pilot.legalId||pilot.id)))return false;
    const objective=def.nodes?.[run.node]?.objective;
    return requires(objective)||(objective?.type==='choice'&&matches(sceneOf(def,run.node)));
  });
}

// Transient and bounded by the ports in one system. A second port cannot
// cash another berth's clearance or reset a rejected offer's price.
const visits=new WeakMap();
export function endDockVisit(pilot){visits.delete(pilot);}
function visitAt(world,pilot,id,navy){
  const entry=visits.get(pilot)?.get(id);
  return entry?.world===world&&entry.navy===navy&&entry.generation===(pilot.account.shipGeneration??0)?entry:null;
}

// Read-only, including for a chart caller whose pilot is in another system.
export function standingDockDenied(world,pilot,portId,navy=systemNavy(world)){
  if(!navy||standingOf(pilot?.account,navy)>thresholds.enemy||worldRegions.get(world)?.trainingReplay||
     world.dockingClosed||world.privatePort?.id===portId||!world.sites.some(s=>s.id===portId&&s.kind==='port'&&!s.destroyed))return false;
  return !visitAt(world,pilot,portId,navy)?.granted&&!requiredBerth(world,pilot,portId);
}

const refusal=navy=>'Docking refused. Your standing with '+navyName(navy)+' is too low. Hail the port from anywhere in this system.';
export function refuseStandingDock(world,pilot,portId){
  if(!standingDockDenied(world,pilot,portId))return false;
  pilot.account.lawNotice=refusal(systemNavy(world));
  return true;
}

const offers=[{price:100,chance:50},{price:200,chance:75},{price:400,chance:100}];
let serial=0;
function quote(site,entry,line){
  entry.token=++serial;
  entry.until=entry.world.tick+120*TICK_HZ;
  return {name:site.name,line,dockBribe:{kind:'port',id:site.id,action:'dock-bribe',tier:entry.tier,token:entry.token,...offers[entry.tier-1]}};
}

// Called only on the port channel. A normal hail never rolls or spends.
export function dockClearanceHail(world,pilot,order,commit){
  const buy=order?.action==='dock-bribe';
  const unavailable=()=>buy?{name:'Dock control',line:'Offer unavailable. Hail the port again. No credits transferred.'}:null;
  if(order?.kind!=='port'||typeof order.id!=='string'||order.id.length>128||!pilot?.account||
     world?.pilots?.get(pilot.id)!==pilot||pilot.docked||pilot.jump||pilot.disabled||pilot.trainingRecoverySeconds||
     !standingDockDenied(world,pilot,order.id))return unavailable();
  const site=world.sites.find(s=>s.kind==='port'&&s.id===order.id);
  const ctx=psiContext(world),psi=ctx&&psiDockingDenied(pilot.account,ctx);
  if(psi?.denied)return {name:site.name,line:denialText(ctx.flags,psi.fine)};
  const navy=systemNavy(world);
  let entry=visitAt(world,pilot,site.id,navy);
  if(!buy){
    if(!entry){
      if(!visits.has(pilot))visits.set(pilot,new Map());
      entry={world,navy,generation:pilot.account.shipGeneration??0,tier:1};
      visits.get(pilot).set(site.id,entry);
    }
    return quote(site,entry,'Docking refused. I can try to clear one landing. You pay only if I succeed.');
  }
  if(!entry||!entry.token||entry.token!==order.token||entry.tier!==order.tier||world.tick>=entry.until)return unavailable();
  const {price,chance}=offers[entry.tier-1],account=pilot.account;
  entry.token=null;
  if(!Number.isFinite(account.credits)||account.credits<price)return {name:site.name,line:'You need '+price+' cr. Nothing paid. Hail again when you have it.'};
  if(chance<100&&simRandom(world)()*100>=chance){
    entry.tier++;
    return quote(site,entry,'Refused. No credits transferred. I can try a higher offer.');
  }
  const balance=account.credits;
  account.credits-=price;
  try{commit?.();}catch{
    account.credits=balance;
    return {name:site.name,line:'The payment could not be recorded. No credits transferred. Hail again to retry.'};
  }
  entry.granted=true;
  if(account.lawNotice===refusal(navy))account.lawNotice='';
  return {name:site.name,line:price+' cr paid. Cleared for one landing here this visit. Brake and request docking.'};
}
