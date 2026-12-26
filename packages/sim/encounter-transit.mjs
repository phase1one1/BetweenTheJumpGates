import {noteCareer} from './pilot-career.mjs';
import {goodNews} from './law-notice.mjs';
import {occupiedHold} from './cargo.mjs';
import {interceptionRisk} from './transit-interception.mjs';
import {standingNotices,suppliers} from './faction-benefits.mjs';
import {standingOf} from './faction-standing.mjs';
import {settleStanding} from './mission-standing-effects.mjs';
import {worldRegions} from './world-region.mjs';
import {rescueLoad,rescueLoadStatus,rescueStanding} from './encounter-memory.mjs';

// Public ports only. The alternate is a different recipient, so the captain
// can divert in flight without a second radio order or a new campaign run.
const ports=[
  {systemId:'epsilon',portId:'station',name:'Babylon 5'},
  {systemId:'new_harbor',portId:'harbor',name:'New Harbor Exchange'},
  {systemId:'copper_exchange',portId:'copper_exchange-port',name:'Mokafa Station'}
];
const referrals={
  'sealed-research':'earth','displaced-passengers':'minbari','coriana-refugees':'minbari',
  'telepath-asylum':'minbari','nightwatch-witness':'ranger','proxima-defectors':'ranger',
  'raid-recorder':'ranger','shipping-attacks':'ranger','stranded-merchants':'drazi',
  'displaced-families':'minbari','diplomatic-passage':'minbari'
};
const discoveries={
  'sealed-research':'The seal transmits a jumpgate timing signature. The missing ship left the beacon route.',
  'resistance-courier':'A family code lights up on the case. The letters are still under seal.',
  'shipping-attacks':'The recovered log shows two ships matching the merchant’s course. Neither broadcast an identity.',
  'raid-recorder':'The recorder repeats a distress call sent before the convoy left port.',
  'ragesh-seed':'A reserve seed list names three farms that lost their entire planting stock.',
  'league-relief':'The outer seal lists three refugee camps sharing a single supply depot.',
  'border-medical':'The clinic’s manifest lists blood plasma. Both receiving teams have cold storage.',
  'liberation-repairs':'The packing list includes a school’s order for water filters.',
  'missing-ship':'The recorder fixes the overdue ship’s last beacon between two outbound relay fixes.',
  'suspicious-shipment':'The manifest copy names the original consignor. The seal numbers also appear on a separate clearance.'
};

// The existing v7 migration uses the original quotes when reconstituting old manifests.
export function buildEncounterTransit(world,pilot,event,standing=[2,1]){
  const {id:themeId,title,kind,faction}=event.theme;
  const [primary,other]=ports.filter(port=>port.systemId!==world.systemId);
  const sponsor=Object.hasOwn(referrals,themeId)?referrals[themeId]:faction;
  return {eventId:event.id,themeId,title,kind,quantity:1,originSystemId:world.systemId,
    generation:pilot.account.shipGeneration??0,
    destination:{...primary,recipient:kind==='cargo'?'Freight Guild':'Relief office',faction:'civilian',credits:100,amount:standing[0]},
    alternate:{...other,recipient:suppliers[sponsor].name+' liaison',faction:sponsor,credits:150,amount:standing[1]}};
}

export const pickupRange=350;
export function transitOffer(world,pilot,event,share,range=Infinity,source='freighter',
  {payOnDelivery=source==='pod',pickupLabel=source}={}){
  if(!world || !event.theme.id)return;
  const transit=buildEncounterTransit(world,pilot,event,[3,2]);
  const free=Math.max(0,pilot.cargoCapacity-occupiedHold(pilot.account));
  const label=(transit.kind==='cargo'?'Carry ':'Take ')+rescueLoad(transit).toLowerCase();
  const quote=port=>{
    const gain=Math.min(port.amount,100-standingOf(pilot.account,port.faction));
    return port.name+' ('+port.credits+' cr, '+rescueStanding(port.faction,gain)+')';
  };
  const delivery='Dock at '+quote(transit.destination)+' or '+quote(transit.alternate);
  const payment=payOnDelivery?'Payment on delivery':share+' cr now';
  const blocked=!(range<=pickupRange)?'Approach within '+pickupRange+' m of the '+pickupLabel+' to collect.':
    pilot.account.encounterTransit?'Finish your existing rescue transfer first.':
    free>=transit.quantity?undefined:'Free one hold unit first.';
  return {action:'rescue-transit',label,credits:share,faction:'civilian',amount:0,transit,
    resolution:rescueLoadStatus(transit)+' · Dock at '+transit.destination.name+' or '+transit.alternate.name,
    terms:payment+' · '+transit.quantity+' hold unit · '+(interceptionRisk(transit.themeId)?'Possible interception · ':
      payOnDelivery&&source==='freighter'?'No specific threat reported for this transfer · ':'')+delivery,
    receipt:rescueLoad(transit)+' aboard. '+transit.quantity+' hold unit reserved. '+payment+'. '+delivery+'.',
    blocked};
}

// Like distressHail, the optional checkpoint runs synchronously. Mutate only
// replacement objects so the caller can retry the exact same landing on error.
function update(account,changes,commit){
  const old={};
  for(const key of Object.keys(changes)){
    if(Object.hasOwn(account,key))old[key]=account[key];
    if(changes[key]===undefined)delete account[key];else account[key]=changes[key];
  }
  try{commit?.();}
  catch(error){
    for(const key of Object.keys(changes))delete account[key];
    Object.assign(account,old);
    throw error;
  }
  return changes.lawNotice;
}

function close(account,line,commit,rewards={}){
  const {eventId:id,originSystemId:systemId,title}=account.encounterTransit;
  const history=account.encounterHistory??[];
  const row={...history.find(entry=>entry.id===id),id,systemId,text:(title+' · '+line).slice(0,180)};
  return update(account,{...rewards,encounterTransit:undefined,lawNotice:Object.keys(rewards).length?goodNews(line):line,
    encounterHistory:[row,...history.filter(entry=>entry.id!==id)].slice(0,5)},commit);
}

export function cancelEncounterTransit(pilot,commit,reason='Transfer closed. No delivery fee.'){
  const account=pilot.account;
  if(!account.encounterTransit)return null;
  return close(account,reason,commit);
}

export function settleEncounterTransit(world,pilot,commit){
  const account=pilot.account,lot=account.encounterTransit;
  if(!lot || worldRegions.get(world)?.trainingReplay)return null;
  if((account.shipGeneration??0)!==lot.generation)
    return close(account,'Ship lost. Rescue transport ended without a delivery fee.',commit);
  if(pilot.jump || pilot.disabled || pilot.trainingRecoverySeconds || !(pilot.hull>0))return null;
  if(!pilot.docked){
    if(lot.kind!=='cargo' || lot.clue || lot.originSystemId===world.systemId)return null;
    const clue=discoveries[lot.themeId]??'The seal confirms the consignment survived the jump intact.';
    return update(account,{encounterTransit:{...lot,clue},lawNotice:clue},commit);
  }
  const port=[lot.destination,lot.alternate].find(p=>p.systemId===world.systemId && p.portId===pilot.portId);
  if(!port || !world.sites.some(s=>s.id===port.portId && !s.destroyed))return null;
  const rewards={credits:account.credits+port.credits,missionStanding:{...account.missionStanding}};
  const changes=settleStanding(rewards,{},[port]);
  const gain=changes[0]?.amount;
  const line=[port.recipient+' at '+port.name+' accepted the '+(lot.kind==='cargo'?'shipment':'passengers'),
    port.credits+' cr',rescueStanding(port.faction,gain),...standingNotices(changes)].join(' · ');
  const closed=close(account,line,commit,rewards);
  if(lot.kind!=='cargo')noteCareer(account,'carried',1);// a party brought to its berth
  return closed;
}
