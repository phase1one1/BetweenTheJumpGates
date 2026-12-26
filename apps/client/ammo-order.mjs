// What an ammunition button at the Outfitter orders, costs and says: one weapon (fillPlan) or the whole ship (restockPlan).
// Rounds the pilot already owns are loaded first, the rest is bought. The server (rearmQuote, beaconQuote, serviceOrder) stays authoritative.
import {ammunition,describePilotFit} from '../../packages/sim/flight-content.mjs';
import {beaconQuote,rearmQuote} from '../../packages/sim/port-services.mjs';
import {beaconAmmoId,beaconKit} from '../../packages/sim/hyperspace-beacons.mjs';
import {mountMagazine} from '../../packages/sim/mount-controls.mjs';
import {slotAmmo} from './outfitter-fit-filter.mjs';

const numeric=value=>new Intl.NumberFormat('en-US',{maximumFractionDigits:1}).format(value);
const cost=price=>price?numeric(price)+' cr':'free';
const rounds=n=>n===1?'1 round':numeric(n)+' rounds';

// How many rounds to offer by default: a full magazine when the pilot can pay for it, otherwise as many as the pilot can afford.
export function ammoOrderDefault({free,unitPrice,credits}) {
  const capacity=Math.max(0,Math.floor(free));
  if(capacity<1)return {quantity:0,max:0,reason:'Magazine full'};
  if(!(unitPrice>0))return {quantity:capacity,max:capacity};
  const affordable=Math.floor(Math.max(0,credits)/unitPrice);
  if(affordable<1)return {quantity:0,max:0,reason:'Not enough credits for one round'};
  const quantity=Math.min(capacity,affordable);
  return {quantity,max:quantity};
}

/** Rounds in the magazine of the weapon in this slot, or beacons in its launcher: {ammoId,loaded,max}. Nothing for a part that uses none. */
export function slotRounds(pilot,fit,slotId){
  const ammoId=slotAmmo(fit,slotId);
  if(!ammunition[ammoId])return;
  if(ammoId===beaconAmmoId){const kit=beaconKit(pilot);return {ammoId,loaded:kit.carried,max:kit.max,stored:kit.stored};}
  const gun=fit.weaponGroups.secondary.find(entry=>entry.mountId===slotId);
  return {ammoId,loaded:mountMagazine(pilot,fit,gun),max:gun.rounds};
}

// The server answers no other ammunition order than 'rearm' in a mission replay, so a replay's plan holds nothing else.
/** Fills one slot. {name,loaded,max,note,label?,reason?,orders,price,most}: no label when there is nothing to press, `most` is the
 *  largest number the pilot can buy. `reserve` and `credits` replace the pilot's own when several slots share them. */
export function fillPlan(pilot,hangar,slotId,{fit=describePilotFit(pilot),replay=false,reserve,credits=pilot.account.credits}={}){
  const held=slotRounds(pilot,fit,slotId);
  if(!held)return;
  const {ammoId,loaded,max,stored=0}=held,beacons=ammoId===beaconAmmoId,needed=Math.max(0,max-loaded);
  const owned=pilot.account.ammoReserve?.[ammoId],inReserve=beacons?stored:reserve??(Number.isSafeInteger(owned)&&owned>0?owned:0);
  const plan={slotId,ammoId,name:ammunition[ammoId].name,loaded,max,needed,stored,fromReserve:0,buy:0,most:0,unitPrice:0,price:0,orders:[]};
  if(!needed)return {...plan,note:beacons?'Full':'Full · '+numeric(inReserve)+' in reserve'};
  const quote=beacons?!replay&&beaconQuote(pilot,hangar):rearmQuote(pilot,hangar,undefined,slotId);
  if(!quote)return {...plan,note:beacons&&replay?'Beacons are not sold in a mission replay.':'Ammunition is unavailable here.'};
  const fromReserve=beacons||replay?0:Math.min(inReserve,needed),rest=needed-fromReserve,unitPrice=quote.unitPrice;
  const offer=ammoOrderDefault({free:rest,unitPrice,credits}),buy=offer.quantity,price=buy*unitPrice;
  const each=numeric(needed)+' needed at '+numeric(unitPrice)+' cr each';
  const orders=[
    ...(fromReserve?[{action:'loadReserve',ammoId,quantity:fromReserve,mountId:slotId}]:[]),
    ...(buy?[beacons?{action:'buyBeacons',quantity:buy}:{action:'rearm',quantity:buy,mountId:slotId}]:[]),
  ];
  let label,note,reason='';
  if(!rest){label='Load '+numeric(fromReserve)+' from reserve · free';note=numeric(inReserve)+' in your reserve';}
  else if(buy===rest){label='Fill · '+cost(price);note=fromReserve?numeric(needed)+' needed: '+numeric(fromReserve)+' from your reserve, '+numeric(buy)+' to buy':each;}
  else if(buy){
    label=fromReserve?'Load '+numeric(fromReserve)+', buy '+numeric(buy)+' · '+cost(price):'Buy '+rounds(buy)+' · '+cost(price);
    note=fromReserve?numeric(needed)+' needed: '+numeric(fromReserve)+' from your reserve. You can afford '+numeric(buy)+' more.':each+'. You can afford '+numeric(buy)+'.';
  }
  else if(fromReserve){label='Load '+numeric(fromReserve)+' from reserve · free';note=numeric(needed)+' needed: '+numeric(fromReserve)+' in your reserve. '+offer.reason+' more.';}
  else {label='Fill · '+cost(rest*unitPrice);reason=offer.reason;note=each+'. '+reason+'.';}
  const summary=plan.name+': '+[fromReserve&&numeric(fromReserve)+' loaded from reserve',buy&&numeric(buy)+' bought for '+numeric(price)+' cr'].filter(Boolean).join(', ')+'.';
  return {...plan,fromReserve,buy,unitPrice,price,orders,label,note,reason,summary,
    most:ammoOrderDefault({free:needed,unitPrice,credits}).quantity,targets:[{slotId,rounds:loaded+fromReserve+buy}]};
}

/** Fills every weapon and the beacon launcher, in mount order; weapons that use the same rounds share the reserve in that order.
 *  Nothing when the ship is full. {orders,price,label,caption,list,reason}: `list` names each slot, `reason` says why it is blocked. */
export function restockPlan(pilot,hangar,{fit=describePilotFit(pilot),replay=false,credits=pilot.account.credits,slotName=id=>id}={}){
  const left={...pilot.account.ammoReserve},fills=[];
  const launcher=fit.installed.find(entry=>slotAmmo(fit,entry.mountId)===beaconAmmoId);
  for(const slotId of [...fit.weaponGroups.secondary.map(gun=>gun.mountId),...(launcher?[launcher.mountId]:[])]){
    const ammoId=slotAmmo(fit,slotId),free=Number.isSafeInteger(left[ammoId])&&left[ammoId]>0?left[ammoId]:0;
    const plan=fillPlan(pilot,hangar,slotId,{fit,replay,reserve:free,credits:Infinity});
    if(!plan?.orders.length)continue;
    left[ammoId]=free-plan.fromReserve;fills.push(plan);
  }
  if(!fills.length)return;
  const sum=key=>fills.reduce((total,plan)=>total+plan[key],0),price=sum('price'),fromReserve=sum('fromReserve'),short=price-credits;
  const plural=plan=>plan.name+(plan.needed===1?'':'s');
  return {
    fills,price,orders:fills.flatMap(plan=>plan.orders),targets:fills.flatMap(plan=>plan.targets),label:'Restock all · '+cost(price),
    caption:fills.length===1?plural(fills[0])+' '+numeric(fills[0].needed):'Fills '+fills.length+' slots',
    list:fills.map(plan=>slotName(plan.slotId)+': '+numeric(plan.needed)+' '+plural(plan)).join('; '),
    reason:short>0?'You need '+numeric(short)+' cr more':'',
    summary:'Restocked '+(fills.length===1?'1 slot':fills.length+' slots')+(price?' for '+numeric(price)+' cr':'')+(fromReserve?', '+rounds(fromReserve)+' from your reserve':'')+'.',
  };
}

/** Sends a plan's orders and remembers them: the buttons stay blocked until the last one is answered, then one line says what happened. */
export function createAmmoRun(submit,{now=()=>performance.now(),limitMs=5000}={}){
  let run;
  const waiting=pilot=>!!run&&(pilot?.account?.lastOrder??0)<run.id&&now()<run.until;
  return {
    waiting,
    /** An order was never answered: the screen redraws once and frees its buttons. */
    stuck:pilot=>!!run&&(pilot?.account?.lastOrder??0)<run.id&&now()>=run.until,
    start(plan,pilot){
      if(!plan.orders.length||plan.reason||waiting(pilot))return false;
      let id;for(const order of plan.orders)id=submit(order);
      run={id,plan,until:now()+limitMs};
      return true;
    },
    /** The summary once every order was answered and every slot holds what the plan promised; '' otherwise, and the port's own answer stands. */
    said(pilot){
      if(!run||pilot.account.lastOrder!==run.id)return '';
      const fit=describePilotFit(pilot);
      return run.plan.targets.every(({slotId,rounds})=>slotRounds(pilot,fit,slotId)?.loaded>=rounds)?run.plan.summary:'';
    },
    reset(){run=undefined;},
  };
}
