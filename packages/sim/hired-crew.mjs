import {shipSales} from './flight-content.mjs';
import {eligibleSale} from './faction-duty.mjs';
import {stocked} from './faction-dealer.mjs';
import {trainedHoldCapacity} from './pilot-training.mjs';
import {commercialContext} from './commercial-terms.mjs';
import {commercialRates} from './commercial-rates.mjs';
import {settleHireCargo} from './commodity-market.mjs';
import {worldRegions} from './world-region.mjs';

export const MAX_HIRES=4;
export const DUTY_SECONDS=900;
export const DUTY_VERSION=2;
const timeTolerance=1e-7;// Repeated fractional ticks can miss an exact minute boundary.

const dutyRates=new Map([
  ['meridian',4],['frontier',6],['gantry',5],['lantern',6],['swift',5],['caravan',10],
  ['flyer',20],['kestrel',20],['aurora',25],['sentri',22],['sky_serpent',24],['frazi',25],
  ['nial',35],['technomage',35],['vorlon-fighter',45],['shadow-fighter',45],['sun-hawk',40],
]);
export const dutyRate=hullId=>dutyRates.get(hullId);

export function hireQuote(pilot,hangar,hullId,context){
  const sale=shipSales.find(row=>row.hullId===hullId);
  const baseRate=dutyRate(hullId);
  if(!sale || hangar?.testMode || !baseRate ||
    !stocked(hangar,'shipyard',hullId) || !eligibleSale(pilot,sale,hangar))return null;
  const baseCapacity=sale.cargoCrates;
  const capacity=trainedHoldCapacity(baseCapacity,pilot.account.training?.ranks??pilot.training?.ranks);
  const rate=Math.max(1,Math.round(baseRate*(100-commercialRates(context?.points).service)/100));
  const due=context?.sponsored?0:rate;
  const captainTier=context?.points>=75?'veteran':'standard';
  const account=pilot.account;
  const reason=context?.points<=-30?'Local crews will not accept a new assignment.':account.hires?.length>=MAX_HIRES?'All four crews are on duty.':
    !(account.credits>=due)?'Insufficient credits to prepay this crew.':'';
  return {rate,due,captainTier,capacity,baseCapacity,reason,name:sale.name,loadoutId:sale.loadoutId};
}

// Called after the port verifies the berth, order sequence and warrant.
export function hireHull(pilot,hangar,order,world){
  const context=commercialContext(pilot.account,pilot.portId,world?.systemId,world);
  const quote=hireQuote(pilot,hangar,order.hullId,context);
  if(!quote || order.variantId!==undefined || !Number.isSafeInteger(order.id) || order.id<=0)
    return 'This ship is unavailable for hire here.';
  if((order.quoteDue!==undefined && order.quoteDue!==quote.due)||(order.quoteRate!==undefined && order.quoteRate!==quote.rate)||
    (order.quoteCaptainTier!==undefined && order.quoteCaptainTier!==quote.captainTier))
    return 'Crew quote changed. Review the current hire terms.';
  if(quote.reason)return quote.reason;
  const {rate,baseCapacity:capacity,loadoutId}=quote;
  const account=pilot.account,hires=account.hires??=[];
  const id='h'+order.id.toString(36);
  if(hires.some(hire=>hire.id===id))return 'This hire is already on duty.';
  let slot=1;
  while(hires.some(hire=>hire.name===quote.name+' '+slot))slot++;
  const name=quote.name+' '+slot;
  hires.push({id,name,hullId:order.hullId,loadoutId,rate,captainTier:quote.captainTier,capacity,
    dutyVersion:DUTY_VERSION,remaining:DUTY_SECONDS,release:false,crates:0,commodityCargo:{}});
  account.credits-=quote.due;
  if(context.sponsored)account.hireSponsorshipDay=context.day;
  return name+' hired with a '+quote.captainTier+' crew for '+quote.due+' cr'+(context.sponsored?' (sponsored; renews at '+rate+' cr)':'')+'. Hail the crew to stop automatic renewal.';
}

export function releaseHire(pilot,id){
  const hire=pilot.account.hires?.find(row=>row.id===id);
  if(!hire)return false;
  hire.release=!hire.release;
  pilot.account.receipt=hire.name+(hire.release?
    (hire.remaining===0?' is finishing paid duty.':' will leave at the end of paid duty.'):' will renew for '+hire.rate+' cr.');
  return true;
}

export function canBillCrew(world,pilot){
  const region=worldRegions.get(world);
  return !!pilot.account?.hires?.length && !pilot.disabled && !pilot.trainingRecoverySeconds && pilot.hull>0 &&
    !world.testMode && !region?.testMode && !region?.trainingReplay && !pilot.replayBaseline &&
    (!region?.missionOnline || region.missionOnline.has(pilot.legalId||pilot.id));
}

function crewNotice(world,pilot,text,notify){
  pilot.account.receipt=text;
  if(notify)notify(text);
  else worldRegions.get(world)?.crewNotice?.(pilot,text);
}

function depart(world,pilot,hire,settle,notify){
  const proceeds=settle(world,pilot,hire);
  const hires=pilot.account.hires;
  hires.splice(hires.indexOf(hire),1);
  crewNotice(world,pilot,hire.name+(hire.release?' finished duty.':' left due to insufficient credits.')+
    (proceeds?' Cargo sold for '+proceeds+' cr.':''),notify);
}

function renew(world,pilot,hire,settle,notify){
  const account=pilot.account;
  if(hire.release || !Number.isSafeInteger(hire.rate) || hire.rate<=0 ||
    !Number.isSafeInteger(account.credits) || account.credits<hire.rate){
    depart(world,pilot,hire,settle,notify);
    return;
  }
  account.credits-=hire.rate;
  hire.remaining=DUTY_SECONDS;
  crewNotice(world,pilot,hire.name+' renewed for '+hire.rate+' cr.',notify);
}

function finishDay(world,pilot,hire,settle,notify){
  hire.remaining=0;
  if(hire.release)depart(world,pilot,hire,settle,notify);
  else if(!pilot.docked)renew(world,pilot,hire,settle,notify);
  else crewNotice(world,pilot,hire.name+' finished a paid day. Renews at departure for '+hire.rate+' cr.',notify);
}

// The signup order is also the payment order when several crews need to renew.
function forDuty(world,pilot,action){
  if(!canBillCrew(world,pilot))return;
  const onError=worldRegions.get(world)?.onError;
  for(const hire of [...pilot.account.hires]){
    try{action(hire);}catch(error){
      if(!onError)throw error;
      try{onError(error,{systemId:world.systemId});}catch{}
    }
  }
}

export function finishHireDay(world,pilot){
  forDuty(world,pilot,hire=>{
    if(hire.remaining>0)finishDay(world,pilot,hire,settleHireCargo);
  });
}

// Run while still berthed, so a crew that leaves sells at this port.
export function launchHires(world,pilot){
  forDuty(world,pilot,hire=>{
    if(hire.remaining===0)renew(world,pilot,hire,settleHireCargo);
  });
}

export function tickHires(world,pilot,dt,settle=settleHireCargo,notify){
  if(!Number.isFinite(dt) || dt<=0)return;
  forDuty(world,pilot,hire=>{
    if(pilot.docked){
      // A hail after the day was used can still release the crew at this berth.
      if(hire.release && hire.remaining===0)depart(world,pilot,hire,settle,notify);
      return;
    }
    // In-flight renewal is immediate at the end of the current paid day.
    // Event-driven completions skip this tick, so two triggers cannot use two days.
    if(hire.remaining===0){renew(world,pilot,hire,settle,notify);return;}
    const remaining=hire.remaining-dt;
    if(remaining>timeTolerance)hire.remaining=remaining;
    else finishDay(world,pilot,hire,settle,notify);
  });
}
