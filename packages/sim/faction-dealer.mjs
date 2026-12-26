import {standingOf,thresholds} from './faction-standing.mjs';
import {sponsorFor,sponsoredStock,suppliers} from './faction-benefits.mjs';
import {systemProfiles} from './galaxy-sortie.mjs';
import {outfitStock} from './flight-content.mjs';
import {contactOutfitIds} from './contact-relationships.mjs';
import {zoneOutfitIds} from './consequences.mjs';
import {hardwareGrades,hardwareInstance} from './hardware-inventory.mjs';
import {consignmentPrice} from './item-affixes.mjs';
import {effectiveMissionStock} from './war-economy.mjs';
import {simNow} from './sim-random.mjs';

const basics=new Set(['laserHead','pulseHead','surveyLance','compactScreen','courierScreen','escortScreen',
  'ablativePlating','courierDrive','gateScanner','vernierJets','fusionReactor','portMarines','navBeaconLauncher']);
function dealerFaction(systemId){
  const culture=systemProfiles[systemId]?.culture;
  return Object.hasOwn(suppliers,culture)?culture:'civilian';
}

export function dealerSummary(pilot,port){
  const faction=dealerFaction(port?.systemId),standing=standingOf(pilot?.account,faction);
  const percent=standing<=thresholds.hostile?0:standing<=thresholds.suspicious?2:standing<thresholds.friendly?5:
    standing<thresholds.trusted?10:standing<thresholds.ally?20:standing<90?35:50;
  const chance=percent/100;
  const requisition=chance>0&&dealers.some(([supplier,home])=>
    home===port?.id&&standingOf(pilot?.account,supplier)>=90);
  const slots=!chance?0:standing>=thresholds.trusted&&!requisition?2:1;
  return {faction,name:suppliers[faction].name,standing,chance,slots,requisition};
}

export function stocked(hangar,section,id) {
  if(!hangar || hangar[section]===false) return false;
  const policy=hangar.missionStock?.[section==='shipyard'?'hulls':'outfits'];
  // P5: a number is a finite quantity (stock effect `limit`); it is on the shelf while any remain.
  if(id!==undefined&&policy&&Object.hasOwn(policy,id))return typeof policy[id]==='number'?policy[id]>0:policy[id];
  const ids=hangar[section]?.stock;
  return id===undefined || !Array.isArray(ids) || ids.includes(id);
}
// Unique outfits are barred from ordinary retail. Standing honors use a separate claim.
export const outfitSellable=item=>Boolean(item)&&item.tier!=='Unique'&&item.rarity!=='Unique';
export function outfitAvailable(pilot,hangar,systemId,item,graph) {
  if(!outfitSellable(item) || !stocked(hangar,'outfitter'))return false;
  if(item.permit && pilot.account?.patrons?.compact!==item.permit)return false;
  const listed=hangar.missionStock?.outfits?.[item.id];
  if(listed===false||listed===0)return false;
  if(listed===true||typeof listed==='number'&&listed>0)return true;
  if(!hangar.testMode&&!basics.has(item.id)&&standingOf(pilot.account,dealerFaction(systemId))<=thresholds.hostile)
    return false;
  if(ordinaryAt(hangar,pilot.portId,item))return true;
  // Faction consequences P3: a station zone the pilot can use may add outfits. hangar.zoneIds is absent for every pilot with no grant.
  const endorsed=graph===undefined&&Array.isArray(hangar.contactOutfitIds)?hangar.contactOutfitIds:contactOutfitIds(pilot,systemId,graph);
  return !!sponsorFor(pilot,item.id)||endorsed.includes(item.id)||
    Boolean(hangar.zoneIds?.length) && zoneOutfitIds(pilot.portId,hangar.zoneIds).has(item.id);
}

// Reserved grades are real Rare hardware. They keep their existing stats, mounts,
// storage and resale rules. Neither Unique drops nor compact gear are for sale.
const dealers=[
  ['narn','narn-port','regimePlating_r2','railgun_r3',['regimeMarines_r3','ablativePlating_r3','defenseMinigun_r3']],
  ['centauri','centauri_prime-port','houseDrive_r2','mediumLauncher_r3',['pivotJets_r3','houseReactor_r3','lightLauncher_r3']],
  ['minbari','minbar-port','latticeShield_r2','laserHead_r3',['defenseLaser_r3','compactScreen_r3','gateScanner_r3']],
  ['earth','sol-port','defenseLaser_r2','pulseHead_r3',['defenseMinigun_r3','fusionReactor_r3','portMarines_r3']],
  ['civilian','harbor','pivotJets_r2','courierDrive_r3',['surveyLance_r3','courierScreen_r3','gateScanner_r3']],
  ['drazi','zhabar-port','gimbalJets_r2','heavyLauncher_r3',['vernierJets_r3','lightLauncher_r3','ablativePlating_r3']],
  ['ranger','minbar-port','listeningArray_r2','escortScreen_r3',['gimbalJets_r3','fusionReactor_r3','vernierJets_r3']]
];
// A supplier whose signature outfit is on open sale at Babylon 5 opens a Rare at Friendly instead. Its base outfit is not sold at that
// port, so the daily random pool never draws it there and stays as it is.
const friendlyRares=[['earth','sol-port','defenseMinigun_r2'],['drazi','zhabar-port','vernierJets_r2']];
const honorStanding=100;
export const factionHonors={
  earth:{name:'Alliance Service Citation',purpose:'For keeping supply lanes open and bringing crews home.',
    choices:['portMarines_u','defenseLaser_u']},
  narn:{name:'Regime Evacuation Laurel',purpose:'For carrying families to safety and holding the evacuation line.',
    choices:['regimePlating_u','regimeMarines_u']},
  centauri:{name:'Republic Trade Star',purpose:'For protecting Republic trade and upholding its inspection rights.',
    choices:['houseDrive_u','houseReactor_u']},
  minbari:{name:'Sanctuary Commendation',purpose:'For defending sanctuary and the ships that seek it.',
    choices:['latticeShield_u','laserHead_u']},
  drazi:{name:'Freehold Convoy Banner',purpose:'For standing with the escort crews that keep the convoys moving.',
    choices:['gimbalJets_u','heavyLauncher_u']},
  ranger:{name:'Anla’Shok Watch Citation',purpose:'For bringing back evidence and keeping the watch.',
    choices:['listeningArray_u','escortScreen_u']},
  civilian:{name:'Harbor Mutual Aid Citation',purpose:'For delivering relief and keeping civilian trade afloat.',
    choices:['pivotJets_u','courierScreen_u']}
};
const homeLines=dealers.flatMap(([faction,port,advanced,elite])=>[
  {port,faction,item:advanced,required:thresholds.trusted},
  {port,faction,item:elite,required:thresholds.ally}
]);
const reserved=new Set(homeLines.map(row=>row.item));
export const reservedLines=[...friendlyRares.map(([faction,port,item])=>({port,faction,item,required:thresholds.friendly})),...homeLines];
const grades=new Map(hardwareGrades().filter(g=>g.rarity==='Rare'&&!g.permit).map(g=>[g.id,g]));
const uniqueGrades=new Map(hardwareGrades().filter(g=>g.rarity==='Unique'&&g.qualityIndex===4&&!g.permit).map(g=>[g.id,g]));
const bases=new Map(outfitStock.map(item=>[item.id,item]));
function blocked(hangar,id){
  const policy=hangar.missionStock?.outfits?.[id];
  return policy===false||policy===0;
}
function open(hangar,grade){
  const base=bases.get(grade.baseOutfitId);
  return outfitSellable(base)&&!base.permit&&!blocked(hangar,base.id)&&!blocked(hangar,grade.id);
}
function ordinaryAt(hangar,portId,base){
  return base.ports?base.ports.includes(portId):stocked(hangar,'outfitter',base.id);
}

// Locked previews carry no purchase token. Mission grants retain priority,
// including inventory essential to the active story.
export function lockedOutfits(pilot,port){
  const hangar=port?.services?.hangar,rows=[];
  if(!stocked(hangar,'outfitter')||hangar.testMode)return rows;
  const {faction,name,standing}=dealerSummary(pilot,port);
  if(standing<=thresholds.hostile){
    for(const item of outfitStock){
      if(!basics.has(item.id)&&outfitSellable(item)&&!item.permit&&ordinaryAt(hangar,port.id,item)&&
        hangar.missionStock?.outfits?.[item.id]===undefined)
        rows.push({outfitId:item.id,price:item.price,faction,name,standing,required:thresholds.hostile+1});
    }
    return rows;
  }
  for(const row of [...sponsoredStock,...reservedLines]){
    if(row.port!==port.id)continue;
    const standing=standingOf(pilot.account,row.faction);
    if(standing>=row.required)continue;
    const grade=grades.get(row.item),base=bases.get(row.item);
    if(grade&&!open(hangar,grade))continue;
    if(!grade&&(!base||blocked(hangar,row.item)||outfitAvailable(pilot,hangar,port.systemId,base)))continue;
    rows.push({outfitId:row.item,price:grade?consignmentPrice(grade.price,1):base.price,
      faction:row.faction,name:suppliers[row.faction].name,standing,required:row.required});
  }
  return rows;
}

function dailyRoll(slot,day){
  let hash=2166136261;
  for(const c of slot+'|'+day)hash=Math.imul(hash^c.charCodeAt(0),16777619);
  hash=Math.imul(hash^(hash>>>16),0x85ebca6b);
  hash=Math.imul(hash^(hash>>>13),0xc2b2ae35);
  return (hash^(hash>>>16))>>>0;
}

// Cache just the public delivery manifest, never a pilot's eligibility, mission
// policy, or sales. The docked snapshot can ask for this many times a second.
const manifests=new Map();
function deliveries(port,day){
  const raw=port.services.hangar,stock=raw.outfitter?.stock;
  const cached=manifests.get(port.id);
  if(cached?.day===day&&cached.stock===stock)return cached.lots;
  const lots=[];
  for(const line of reservedLines){
    if(line.port===port.id)lots.push({slot:port.id+':'+line.faction+':'+line.required,grade:grades.get(line.item),line});
  }
  // Draw both before filtering, so a higher standing or sale can't change the
  // other slot. Preserve the old UTC day, hash and sold key for slot one.
  const standard={...raw,missionStock:undefined};
  const pool=[...grades.values()].filter(g=>{
    const base=bases.get(g.baseOutfitId);
    return !reserved.has(g.id)&&base&&ordinaryAt(standard,port.id,base);
  });
  for(const slot of [port.id,port.id+':2']){
    if(!pool.length)break;
    const roll=dailyRoll(slot,day);
    const [grade]=pool.splice(Math.floor(roll/100)%pool.length,1);
    lots.push({slot,grade,roll:roll%100});
  }
  // Keep the random pool intact. A grade drawn for the first slot stays
  // reserved there even after a sale. Both Minbar suppliers share slot two.
  const first=lots.find(entry=>entry.slot===port.id);
  for(const [faction,home,,,choices] of dealers){
    if(home!==port.id)continue;
    for(const item of choices){
      if(first?.roll<50&&first.grade.id===item)continue;
      lots.push({slot:port.id+':2',grade:grades.get(item),line:{faction,required:90}});
    }
  }
  if(manifests.size>=64)manifests.delete(manifests.keys().next().value);
  manifests.set(port.id,{day,stock,lots});
  return lots;
}

function quote({slot,grade,line},day){
  const id='consignment-'+slot+'-'+day+(line?.required===90?'-'+grade.id:'');
  const unit=hardwareInstance(grade,id,line?{mode:'legacy'}:undefined);
  return {id,slot,day,outfitId:unit.outfitId,label:unit.name,affixes:unit.affixes,
    price:consignmentPrice(grade.price,unit.affixes?.length??1),
    ...(line&&{faction:line.faction,factionName:suppliers[line.faction].name,required:line.required})};
}

export function dealerLots(world,port,pilot,now=simNow(world)){
  const rows=[],raw=port?.services?.hangar;
  if(!world||world.tradeRestricted||!stocked(raw,'outfitter')||!Number.isFinite(now))return rows;
  const {chance,slots}=dealerSummary(pilot,port);
  if(!slots)return rows;
  const policy=raw.missionStock??effectiveMissionStock(world);
  const hangar=policy?{...raw,missionStock:policy}:raw;
  const day=Math.floor(now/86400000);
  for(const entry of deliveries(port,day)){
    const {grade,line,slot,roll}=entry;
    if(line){
      if(standingOf(pilot?.account,line.faction)<line.required)continue;
    }else if(roll>=chance*100||slots<2&&slot!==port.id)continue;
    if(world.soldConsignments?.[slot]>=day||!open(hangar,grade))continue;
    rows.push(entry.lot??=quote(entry,day));
  }
  return rows;
}

export function dealerHonorStatus(pilot,port){
  const rows=[];
  for(const [faction,home] of dealers){
    if(home!==port?.id)continue;
    const standing=standingOf(pilot?.account,faction);
    const claimed=pilot?.account?.factionHonors?.[faction];
    rows.push({faction,standing,claimed,name:factionHonors[faction].name,factionName:suppliers[faction].name});
  }
  return rows;
}

const honorOffers=Object.fromEntries(Object.entries(factionHonors).map(([faction,honor])=>[faction,honor.choices.map(gradeId=>{
  const id='standing-honor-'+faction+'-'+gradeId;
  const grade=uniqueGrades.get(gradeId),unit=hardwareInstance(grade,id,{mode:'legacy'});
  const lot={id,outfitId:unit.outfitId,label:unit.name,affixes:unit.affixes,price:0,
    faction,factionName:suppliers[faction].name,required:honorStanding,honor:honor.name};
  return {grade,lot};
})]));

// The offered designs are permanent. Eligibility and any active supply policy
// are checked anew both for the docked view and when processing the choice.
export function dealerHonorLots(world,port,pilot){
  const raw=port?.services?.hangar;
  if(!world||world.testMode||world.tradeRestricted||raw?.testMode||!stocked(raw,'outfitter')||
    standingOf(pilot?.account,dealerFaction(port.systemId))<=thresholds.hostile)return [];
  const policy=raw.missionStock??effectiveMissionStock(world);
  const hangar=policy?{...raw,missionStock:policy}:raw;
  return dealerHonorStatus(pilot,port).flatMap(({faction,standing,claimed})=>
    claimed||standing<honorStanding?[]:honorOffers[faction].filter(({grade})=>open(hangar,grade)).map(({lot})=>lot));
}

export function rareConsignment(world,port,now=simNow(world)){
  return dealerLots(world,port,undefined,now)[0];
}
