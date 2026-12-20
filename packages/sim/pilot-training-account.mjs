import {PILOT_TRAINING_SKILLS,pilotTrainingLevel,trainedHoldCapacity,validatePilotTrainingRanks} from './pilot-training.mjs';
import {occupiedHold} from './cargo.mjs';
import {describeLoadout,resolvePilotLoadout,trainingHull} from './flight-content.mjs';
import {resetBalance} from './pilot-training-resets.mjs';

export function trainingView(account){
  const current=account?.training;
  const xp=Number.isSafeInteger(current?.xp)?Math.max(0,current.xp):0;
  const revision=Number.isSafeInteger(current?.revision)&&current.revision>=0?current.revision:0;
  const ranks=current?.ranks??{};
  return {xp,revision,ranks,cooldowns:current?.cooldowns??{},resets:resetBalance(current)};
}

export function awardTrainingXp(account,points){
  if(!account||!Number.isSafeInteger(points)||points<=0)return 0;
  const current=trainingView(account);
  const xp=current.xp+Math.min(points,Number.MAX_SAFE_INTEGER-current.xp);
  if(xp===current.xp)return 0;
  account.training={...account.training,...current,xp};
  return xp-current.xp;
}

// Resolve at the saved ranks first. A fit dependent on the bonus may no longer
// resolve at the proposed ranks, and we need its full mass including loaded ammo.
function massRefusal(fit,ranks,parked=false){
  if(!fit)return 'Check the parked ship’s fit before refunding Load Distribution.';
  const excess=fit.massKg-trainingHull(fit.hull,ranks).outfitMassKg;
  if(excess>0)return `Remove ${Math.ceil(excess*100)/100} kg from the ${parked?'parked ':''}${fit.hull.name} before refunding Load Distribution.`;
  // A retrofit id must also resolve its original mount configuration on reload.
  if(!describeLoadout(fit.id,ranks))return `Refit the ${parked?'parked ':''}${fit.hull.name} before refunding Load Distribution.`;
}
function checkCapacity(pilot,current,ranks){
  const cargoChange=(ranks['cargo-1']??0)-(current['cargo-1']??0);
  const massChange=(ranks['mass-1']??0)-(current['mass-1']??0);
  if(!cargoChange&&!massChange)return {};
  const account=pilot.account,fit=resolvePilotLoadout(pilot);
  if(!fit)return {reason:'Check your current fit before changing capacity training.'};
  const cargoCapacity=trainingHull(fit.hull,ranks).cargoCrates;
  if(cargoChange<0){
    const excess=occupiedHold(account)-cargoCapacity;
    if(excess>0)return {reason:`Free ${excess} hold ${excess===1?'unit':'units'} on the ${fit.hull.name} before refunding Cargo Stowage.`};
    for(const hire of account.hires??[]){
      const excess=occupiedHold(hire)-trainedHoldCapacity(hire.capacity,ranks);
      if(excess>0)return {reason:`Free ${excess} hold ${excess===1?'unit':'units'} on ${hire.name} before refunding Cargo Stowage.`};
    }
  }
  if(massChange<0){
    const reason=massRefusal(fit,ranks);
    if(reason)return {reason};
    // Freight travels with the pilot. Parked ships keep their own fittings and magazines.
    for(const ship of account.parkedShips??[]){
      const base=describeLoadout(ship.loadoutId,current);
      const parked=ship.retrofit?resolvePilotLoadout({...ship,hullId:base?.hullId,
        account:{...account,activeShipId:ship.id,activeRetrofit:ship.retrofit,hardwareMounts:ship.hardwareMounts}}):base;
      const refusal=massRefusal(parked,ranks,true);
      if(refusal)return {reason:refusal};
    }
  }
  return {cargoCapacity};
}

export function changeTrainingAllocation(pilot,request,{activeTechnique=false}={}){
  if(!pilot?.account)return {ok:false,reason:'Pilot training is unavailable.'};
  if(pilot.jump||pilot.hyper)return {ok:false,reason:'Wait until the jump is complete to change training.'};
  if(pilot.disabled||(Number.isFinite(pilot.hull)&&pilot.hull<=0)||pilot.trainingRecoverySeconds>0)return {ok:false,reason:'Recover your ship before changing training.'};
  if(activeTechnique)return {ok:false,reason:'Wait for the active technique to end before changing training.'};
  const current=trainingView(pilot.account);
  if(request?.revision!==current.revision)return {ok:false,revision:current.revision,reason:'The training record changed. Review the latest allocation.'};
  if(current.revision===Number.MAX_SAFE_INTEGER)return {ok:false,reason:'The training record cannot be changed.'};
  const {action,skillId}=request;
  let ranks;
  if(action==='train'&&Object.keys(request).length===3&&PILOT_TRAINING_SKILLS.some(skill=>skill.id===skillId)){
    ranks={...current.ranks,[skillId]:(current.ranks[skillId]??0)+1};
    if(!validatePilotTrainingRanks(ranks,pilotTrainingLevel(current.xp)).ok)return {ok:false,reason:'This rank is unavailable.'};
  }else if(action==='reset'&&Object.keys(request).length===2){
    if(!current.resets)return {ok:false,reason:'Complete a campaign chapter to earn a skill reset.'};
    if(!Object.values(current.ranks).some(rank=>rank>0))return {ok:false,reason:'There are no spent points to reset.'};
    ranks={};
  }else return {ok:false,reason:'Choose a skill to train or reset all skills.'};
  const capacity=checkCapacity(pilot,current.ranks,ranks);
  if(capacity.reason)return {ok:false,reason:capacity.reason};
  const revision=current.revision+1;
  pilot.account.training={...pilot.account.training,...current,revision,ranks,resets:current.resets-(action==='reset'?1:0)};
  if(capacity.cargoCapacity!==undefined)pilot.cargoCapacity=capacity.cargoCapacity;
  return {ok:true,revision};
}
