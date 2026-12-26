// Data model of the compact outfit stat card (Diablo II style): what the card says, with no DOM.
// One model feeds every place the card appears: the Dealer, the Ship locker and Bonded Storage detail panes, and the
// hover card on a ship slot. See outfit-card.js for the markup.
//
// Order of the card: name in the grade colour; type, slot and mass; up to three core stats, chosen per category;
// properties that differ from standard, one short line each; requirements (red only when unmet); price and actions;
// and a collapsed About with the supplier, origin, description and the full data.
import catalog from '../../packages/sim/outfit-catalog.json' with {type:'json'};
import {damageTypes,describePilotFit,getFittingOutfit,replacementPreview,weapons,ammunition} from '../../packages/sim/flight-content.mjs';
import {empBlastSummary,inventoryDisplayName,weaponShotDamage} from '../../packages/sim/catalog-presentation.mjs';
import {mageToolProfileForOutfit} from '../../packages/sim/mage-tools.mjs';
import {driveRatingOf,hyperLaneOfFit,noTraits,qualityMultOf} from '../../packages/sim/hyperspace.mjs';
import {shipSpeedScale} from '../../packages/sim/ship-speed.mjs';
import {boostText,signatureLine,signatureOf} from '../../packages/sim/item-affixes.mjs';
import {holdConversionGain} from '../../packages/sim/hold-conversion.mjs';
import {mountLabel} from './mount-labels.mjs';
import {beaconProfile} from '../../packages/sim/hyperspace-beacons.mjs';
import {detailGroups,fmt,identityLine} from './outfit-card-details.mjs';
import {buildComparison,capacitorLasts,damagePerSecond,deltaText,shown,trainedWeapon} from './outfit-card-compare.mjs';
import {pilotTrainingPreview} from './pilot-training-preview.mjs';
import {ELITE_RARITY,eliteDesignFor} from './elite-item-presentation.mjs';
import {auxiliaryReactorBonusW,auxiliaryReactorSlot} from '../../packages/sim/systems-stock.mjs';

export const GRADES=Object.freeze({regular:'Common',rare:'Rare',unique:'Unique',elite:ELITE_RARITY});
const typeNames={weapon:'Weapon',drive:'Drive',shield:'Shield',plating:'Armor',reactor:'Reactor',thrusters:'Thrusters',scanner:'Scanner',
  marines:'Marines',hold:'Mass expansion',auxiliary:'Auxiliary','mage-utility':'Mage tool',adapter:'Adapter',ammunition:'Ammunition'};
const slotNames={drive:'Drive',shield:'Shield',plating:'Armor',reactor:'Reactor',thrusters:'Thrusters',scanner:'Scanner',marines:'Marines',hold:'Hold',
  auxiliary:'Auxiliary','mage-utility':'Mage tool',adapter:'Adapter'};

export function gradeOf(item,outfit){
  const raw=item?.rarity??(item?.namedId?'Unique':outfit?.rarity??outfit?.tier??item?.tier??'Regular');
  const grade=String(raw).toLowerCase();
  if(grade===ELITE_RARITY.toLowerCase()||eliteDesignFor(item,outfit))return 'elite';
  return grade==='unique'||grade==='relic'?'unique':grade==='rare'?'rare':'regular';
}

// Everything the card needs to know about the thing it describes, from a dealer listing, a stored hardware item or an
// auxiliary component.
export function cardSubject(item){
  if(!item)return;
  const elite=eliteDesignFor(item);
  const outfitId=elite?.id??item.outfitId??item.id;
  const outfit=getFittingOutfit(outfitId);
  if(item.category==='ammunition'||ammunition[item.id]&&!outfit){
    const round=ammunition[item.id]??item;
    return {kind:'ammunition',item,round,name:round.name??item.name,grade:'regular',massKg:round.massKg??item.massKg};
  }
  const template=elite?catalog[elite.baseOutfitId]:item.template&&item.template!=='hardware'?catalog[item.template]:catalog[String(item.id).replace(/_(r\d+|u)(_[a-z]{1,3}\d+)*$/,'')];
  if((item.category==='auxiliary'||template?.category==='auxiliary')&&!outfit){
    const def=template??{};
    return {kind:'auxiliary',item,def,elite,name:elite?.name??inventoryDisplayName(item)??item.name??def.name,grade:gradeOf(item,def),massKg:item.massKg??def.massKg??12};
  }
  if(!outfit)return {kind:'unknown',item,elite,name:elite?.name??item.name??String(item.id),grade:gradeOf(item),massKg:item.massKg??0};
  const kind=outfit.weapon?'weapon':outfit.shield?'shield':outfit.category;
  return {kind,item,outfit,elite,name:elite?.name??item.name??outfit.name,grade:gradeOf(item,outfit),massKg:outfit.massKg??item.massKg??0};
}

// ---- core stats --------------------------------------------------------------------------------------------------

function hullDrive(fit){return fit?.hull?.drive??{};}
function driveFigures(outfit,fit){
  const speedMultiplier=outfit.speedMultiplier??1;
  const baseSpeed=hullDrive(fit).driveSupportedSpeedMps;
  const lane=hyperLaneOfFit({installed:[{id:outfit.id,socket:'drive'}]});
  return {
    hyper:Number((driveRatingOf(outfit)*qualityMultOf(outfit)).toFixed(2)),
    lock:Math.round(lane.range),
    speed:Number.isFinite(baseSpeed)?baseSpeed*1.25*shipSpeedScale*speedMultiplier:undefined,
    traits:lane.traits,
  };
}
// [{key,label,value,unit,decimals,low}] in display order; at most three, four for point defense. low: smaller is better.
// `weapon` is the profile to describe, when it is not the one the outfit fires as fitted (the pilot's trained one).
export function coreStats(subject,fit,mountId,weapon){
  const {kind,outfit}=subject;
  const stat=(key,label,value,unit='',decimals=0,low=false)=>Number.isFinite(value)?{key,label,value,unit,decimals,low}:undefined;
  let rows=[];
  if(kind==='weapon'){
    const w=weapon??weapons[outfit.weapon],dps=w&&stat('dps','Damage per second',damagePerSecond(w));
    // Point defense shows four numbers. Its range against ships compares with any other weapon's range.
    if(w?.pointDefense)rows=[stat('intercept','Intercept range',w.range,' m'),stat('hit','Hit chance',Math.round((w.interceptChance??0)*100),' %'),dps,stat('range','Ship range',w.shipRange??w.range,' m')];
    else if(w)rows=[dps,stat('range','Range',w.range,' m'),stat('damage',w.burstShots>1?'Damage per burst':'Damage per shot',weaponShotDamage(w),'',1)];
  }else if(kind==='drive'){
    const f=driveFigures(outfit,fit);
    rows=[stat('hyper','Hyper rating',f.hyper,'',2),stat('lock','Lock range',f.lock,' m'),stat('speed','Speed',f.speed,' m/s')];
  }else if(kind==='shield')rows=[stat('shield','Capacity',outfit.shield,' HP'),stat('recharge','Recharge',outfit.recharge,' HP/s')];
  else if(kind==='plating')rows=[stat('armor','Armor',outfit.armor,' HP')];
  else if(kind==='reactor'){
    const base=hullDrive(fit).reactorAvailableW;
    const installedIn=slot=>getFittingOutfit(fit?.installed.find(part=>part.mountId===slot)?.id);
    if(mountId===auxiliaryReactorSlot){
      const bonus=auxiliaryReactorBonusW(outfit);
      rows=[stat('aux-output','Added output',bonus/1e6,' MW',3),
        stat('output','Ship output',(base+(installedIn('reactor')?.reactorBonusW??0)+bonus)/1e6,' MW',3)];
    }else{
      const output=(base??0)+(outfit.reactorBonusW??0)+auxiliaryReactorBonusW(installedIn(auxiliaryReactorSlot));
      rows=[stat('output','Output',output/1e6,' MW',1)];
    }
  }else if(kind==='thrusters')rows=[stat('agility','Agility',outfit.turnBonusPercent??0,' %')];
  else if(kind==='scanner'&&outfit.navBeacons){
    const profile=beaconProfile(outfit.id);
    rows=[stat('range','Beacon clear range',profile.rangeM/1000,' km',1),stat('carry','Beacon capacity',profile.max)];
    if(subject.elite)rows.push(stat('cycle','Launch cycle',profile.cooldownSeconds,' s',1,true));
  }
  else if(kind==='scanner')rows=[stat('reach','Scan range',outfit.scanHops,outfit.scanHops===1?' hop':' hops'),stat('contacts','Contacts',outfit.scanLimit)];
  else if(kind==='marines')rows=[stat('boarding','Boarding',outfit.marineBonusPoints,' pp')];
  else if(kind==='hold')rows=[stat('hold','Hold given up',outfit.holdUnits,' units'),stat('fitting','Fitting capacity',outfit.holdFittingGainKg??holdConversionGain(outfit.holdUnits),' kg')];
  else if(kind==='mage-utility'){
    const tool=mageToolProfileForOutfit(outfit.id);
    if(tool)rows=[stat('charges','Charges',tool.charges,' per sortie'),stat('cooldown','Cooldown',tool.cooldownMs/1000,' s'),
      tool.repairHull?stat('repair','Repairs',tool.repairHull,' hull'):tool.active===false?undefined:stat('duration','Lasts',tool.durationMs/1000,' s')];
  }else if(kind==='auxiliary'){
    const {item,def}=subject,value=item.stat??item.baseStat??def.baseStat;
    rows=[stat('effect',(item.statLabel||def.statLabel||'Effect').replace(/^./,c=>c.toUpperCase()),value,item.statUnit??def.statUnit??'%',1)];
  }else if(kind==='ammunition'){
    const {round}=subject;
    rows=[stat('mass','Mass per round',round.massKg,' kg',2),stat('price','Price per round',subject.item?.price??round.price,' cr')];
  }
  return rows.filter(Boolean).slice(0,4);
}

// ---- comparison --------------------------------------------------------------------------------------------------

// The outfit installed where this subject would go, or undefined.
export function installedCounterpart(subject,fit,mountId){
  if(!fit||!subject.outfit)return;
  let held;
  if(subject.kind==='weapon'){
    const group=subject.outfit.group??'primary';
    // Any weapon mount takes any weapon: compare with the weapon in the chosen mount, else the first fitted weapon on the same trigger.
    const mount=(mountId&&fit.hull.mounts.find(m=>m.id===mountId&&m.offset))??fit.hull.mounts.find(m=>m.id===fit.weaponGroups?.[group]?.[0]?.mountId);
    held=mount&&fit.installed.find(i=>i.mountId===mount.id);
  }else if(subject.kind==='shield')held=fit.installed.find(i=>getFittingOutfit(i.id)?.shield);
  else held=fit.installed.find(i=>i.mountId===(subject.kind==='reactor'&&mountId===auxiliaryReactorSlot?mountId:subject.kind));
  const outfit=held&&getFittingOutfit(held.id);
  return outfit&&outfit.id!==subject.outfit.id?{...held,outfit}:undefined;
}
// The change of each headline figure: the difference between the two numbers on screen, or "same" when they are equal.
export function deltas(stats,counterStats){
  const out={};
  for(const row of stats){
    const other=counterStats.find(entry=>entry.key===row.key);
    if(!other||row.key==='effect'&&other.label!==row.label)continue; // two auxiliaries that boost different things
    const diff=Number((shown(row.value,row.decimals)-shown(other.value,row.decimals)).toFixed(row.decimals));
    // direction is better (green) or worse (red), not the sign: a shorter launch cycle is better.
    out[row.key]=diff?{direction:(diff>0)!==Boolean(row.low)?'up':'down',text:deltaText(diff,row.decimals,row.unit)}:{direction:'same',text:'same'};
  }
  return out;
}

// ---- properties ----------------------------------------------------------------------------------------------------

const percent=value=>fmt(Math.round(value*100));
export function traitLines(traits){
  const lines=[];
  if(!traits)return lines;
  if(traits.beamSurge?.bonus>0)lines.push('Clean handoff: +'+percent(traits.beamSurge.bonus)+' % speed for '+fmt(traits.beamSurge.seconds)+' s');
  if(traits.beamSpeed>0)lines.push('Faster beam: +'+percent(traits.beamSpeed)+' % lane speed');
  if(traits.stormLockFactor>noTraits.stormLockFactor)lines.push('Storm lock: '+percent(traits.stormLockFactor)+' % of lock range in a storm');
  if(traits.hopSkips?.count>0)lines.push(fmt(traits.hopSkips.count)+(traits.hopSkips.count===1?' hop skip':' hop skips'));
  return lines;
}
function damageProperty(w){
  const layers=damageTypes[w.damageType];
  if(!layers)return;
  const best=Object.entries(layers).sort((a,b)=>b[1]-a[1]);
  if(best[0][1]-best[1][1]<.1)return;
  return {shield:'Strong against shields',armor:'Strong against armor',hull:'Strong against hulls'}[best[0][0]];
}
// The main boost of a Rare or Unique, for example "+3 damage". The grade colour says which it is, so there is no "(rare roll)" tag.
function rollLine(item,outfit){
  const unit=(item.statUnit??outfit?.statUnit??'').trim();
  const label=String(item.statLabel??outfit?.statLabel??'').toLowerCase().replace(/^(base|beam|rated) /,'').replace(/ multiplier$/,'').trim();
  const amount=item.rolledBonus>0?item.rolledBonus:item.signatureBonus>0?item.signatureBonus:0;
  const suffix=/damage/.test(label)?(unit==='%'?'%':''):unit?' '+unit:'';
  return amount>0?['+'+fmt(amount,2)+suffix+' '+(label||'bonus')]:[];
}
// Item boosts (spec 19.1): the main boost first, then one line per extra boost. The stored list wins; a grade without one has its main boost only.
export function boostLines(subject){
  const {item,outfit}=subject;
  if(subject.grade==='regular')return [];
  if(subject.elite)return subject.elite.boost?[subject.elite.boost]:[];
  const extra=(item.affixes??outfit?.affixes??[]).filter(row=>!row.main);
  return [...rollLine(item,outfit??subject.def),...extra.map(boostText)].filter(Boolean);
}
// Short lines for what differs from standard. Numbers that are secondary live in the details (outfit-card-details.mjs).
export function properties(subject,fit){
  const {kind,outfit}=subject;
  const lines=[];
  if(kind==='weapon'){
    const w=weapons[outfit.weapon];
    if(w){
      const strong=damageProperty(w);
      if(strong&&!w.pointDefense)lines.push(strong);
      if(w.emp)lines.push(empBlastSummary(w));
      else if(w.ammo&&ammunition[w.ammo]?.blast){const b=ammunition[w.ammo].blast;lines.push('Blast: '+(b.fullRadius>0?'full to '+fmt(b.fullRadius)+' m':'full at the burst, fading')+', none at '+fmt(b.radius)+' m; hits allies');}
      if(w.ammo)lines.push('Uses '+(ammunition[w.ammo]?.name??w.ammo)+(outfit.magazine?', '+fmt(outfit.magazine)+' loads':''));
    }
  }else if(kind==='drive'){
    lines.push(...traitLines(driveFigures(outfit,fit).traits).slice(0,2));
  }else if(kind==='thrusters'){
    if(outfit.rollBonusPercent)lines.push('Roll +'+fmt(outfit.rollBonusPercent)+' % more');
  }else if(kind==='scanner'&&outfit.navBeacons){
    lines.push('Fits the scanner slot; replaces your scanner');
    lines.push('Beacons are bought as ammunition');
  }else if(kind==='ammunition'){
    const {round}=subject;
    if(round.description)lines.push(round.description);
  }
  if(outfit?.factory)lines.push('Built with the hull: replacing it sends it to your locker');
  return [...new Set(lines)].slice(0,5);
}

// ---- requirements ------------------------------------------------------------------------------------------------

export function slotLabel(subject,fit,mountId){
  if(subject.kind==='weapon'){
    const mount=mountId&&fit?.hull.mounts.find(m=>m.id===mountId);
    return mount?mountLabel(mount)+' mount':'Weapon mount';
  }
  if(subject.kind==='shield')return 'Shield';
  if(subject.kind==='reactor'&&mountId===auxiliaryReactorSlot)return mountLabel(mountId);
  return slotNames[subject.kind]??'Ship';
}
// The requirement chips: {text,met}. Only a permit or a tool authorization is listed while met; a slot or fit refusal is listed red
// with its reason. Mass is the comparison's job (a fit problem comes first there). Nothing for an item that is already installed.
export function requirements(subject,{fit,pilot,mountId,testMode=false,installed=false}={}){
  if(installed||!subject.outfit)return [];
  const out=[];
  const permit=subject.item.permit??subject.outfit.permit;
  if(permit)out.push({text:permit[0].toUpperCase()+permit.slice(1)+' permit',met:testMode||pilot?.account?.patrons?.compact===permit});
  if(subject.kind==='mage-utility')out.push({text:'Mage service fit or Test mode',met:testMode||pilot?.account?.patrons?.compact==='haven'});
  if(!fit)return out;
  const preview=replacementPreview(fit,subject.outfit.id,true,['weapon','reactor'].includes(subject.kind)?mountId:undefined);
  if(preview.installed)return [];
  for(const reason of preview.limits??[]){
    if(/^Mass exceeds/.test(reason)||/^Every weapon mount is in use/.test(reason))continue; // the comparison leads with these
    if(/requires|Requires|slot|mount|hull/i.test(reason))out.push({text:slotLabel(subject,fit,mountId)+(subject.kind==='weapon'?'':' slot'),met:false,reason});
    else out.push({text:reason,met:false});
  }
  return out;
}

// ---- the whole model ---------------------------------------------------------------------------------------------

// The in-world quote of a weapon ({text,by}). Rare and Unique grades inherit the base outfit's line; a Unique may carry its own uniqueQuote.
export function quoteOf(subject){
  const {outfit,item}=subject;
  if(!outfit)return;
  const baseId=outfit.baseOutfitId??item?.baseOutfitId??String(outfit.id).replace(/_(r\d+|u)(_[a-z]{1,3}\d+)*$/,'');
  const base=baseId&&baseId!==outfit.id?getFittingOutfit(baseId):undefined;
  const quote=(subject.grade==='unique'&&(outfit.uniqueQuote??base?.uniqueQuote))||outfit.quote||base?.quote;
  return quote?.text&&quote?.by?{text:quote.text,by:quote.by}:undefined;
}

export function cardModel(item,{fit,pilot,mountId,testMode=false,installed=false,price,priceNote,showDelta=true,fittedAux}={}){
  const subject=cardSubject(item);
  if(!subject)return;
  fit??=pilot?.loadoutId?describePilotFit(pilot):undefined;
  const auxiliaryReactor=subject.kind==='reactor'&&mountId===auxiliaryReactorSlot;
  const stats=coreStats(subject,fit,mountId);
  const counter=showDelta&&!installed?installedCounterpart(subject,fit,mountId):undefined;
  const counterStats=counter?coreStats({...subject,kind:subject.kind,outfit:counter.outfit,item:counter.outfit},fit,mountId):
    showDelta&&!installed&&subject.kind==='auxiliary'&&fittedAux&&fittedAux.id!==subject.item.id?coreStats({kind:'auxiliary',item:fittedAux,def:catalog[fittedAux.template]??{}},fit):[];
  const changes=counterStats.length?deltas(stats,counterStats):{};
  const slot=subject.kind==='ammunition'?'Ammunition':slotLabel(subject,fit,mountId);
  const {grade,elite}=subject;
  const boosts=boostLines(subject),boostCount=elite?boosts.length:(subject.item.affixes??subject.outfit?.affixes)?.length??(boosts.length||1);
  const origin=subject.item.origin??subject.outfit?.origin??subject.def?.origin??subject.outfit?.faction??subject.def?.faction;
  const counterName=counter?.outfit.name??(counterStats.length?inventoryDisplayName(fittedAux):undefined);
  const rows=stats.map(row=>({...row,num:fmt(row.value,row.decimals),text:fmt(row.value,row.decimals)+row.unit,delta:changes[row.key]}));
  const training=pilotTrainingPreview(subject,{fit,pilot,mountId,installed});
  const trainingCounter=counter&&pilotTrainingPreview({...subject,outfit:counter.outfit,item:counter.outfit},{fit,pilot,mountId,installed:true});
  // A weapon's trained figures all come from one trained profile, so damage per second always agrees with range and damage.
  const trainedRows=(rows,preview,of)=>of.kind==='weapon'&&pilot?coreStats(of,fit,mountId,trainedWeapon(weapons[of.outfit.weapon],pilot)):
    rows.map(row=>{const effect=preview?.rows.find(entry=>entry.coreKey===row.key);return effect?{...row,value:effect.effective}:row;});
  const trainedStats=trainedRows(stats,training,subject);
  const trainedCounter=counter?trainedRows(counterStats,trainingCounter,{...subject,outfit:counter.outfit,item:counter.outfit}):counterStats;
  const skillChanges=trainedCounter.length?deltas(trainedStats,trainedCounter):{};
  const skillRows=trainedStats.map(row=>({...row,num:fmt(row.value,row.decimals),text:fmt(row.value,row.decimals)+row.unit,delta:skillChanges[row.key]}));
  const all=properties(subject,fit),strong=all.find(line=>/^Strong against/.test(line));
  const signature=elite?.signature?.text?'Signature · '+elite.signature.text:
    grade==='unique'?signatureLine(signatureOf(subject.outfit?.baseOutfitId??subject.item.baseOutfitId??(subject.kind==='auxiliary'?subject.item.template:subject.outfit?.id))):undefined;
  return {
    id:subject.item.id,name:subject.name,grade,gradeLabel:GRADES[grade],installed,
    weapon:subject.kind==='weapon',type:(grade==='regular'?'':GRADES[grade]+' ')+(typeNames[subject.kind]??'Outfit').toLowerCase().replace(/^./,c=>grade==='regular'?c.toUpperCase():c),
    slot,massKg:subject.massKg,massText:subject.outfit?.factory?'built in':fmt(subject.massKg,1)+' kg',
    boostLabel:grade==='rare'&&boostCount>1?boostCount+' boosts':'',boostCount:grade==='regular'?0:boostCount,
    ident:auxiliaryReactor?'Adds 50% of the upgrade’s bonus output.':elite&&subject.kind==='mage-utility'?undefined:identityLine(subject,strong),
    stats:rows,skillStats:skillRows,training,counterName,
    // How long the capacitor feeds this weapon. A card with a comparison says it there, when it changes.
    capacitor:installed&&subject.kind==='weapon'&&fit?{fitted:capacitorLasts(weapons[subject.outfit.weapon],fit).text,trained:capacitorLasts(trainedWeapon(weapons[subject.outfit.weapon],pilot),fit,pilot).text}:undefined,
    boosts,
    tradeoff:auxiliaryReactor?undefined:elite?.tradeoff,
    skillInteraction:auxiliaryReactor?undefined:elite?.skills,
    signature:auxiliaryReactor?(signature?'Signature activates in the main reactor bay.':undefined):signature,
    props:all.filter(line=>line!==strong),
    comparison:installed||!showDelta?undefined:buildComparison(subject,{fit,pilot,mountId,counter,stats:rows,counterName}),
    skillComparison:installed||!showDelta?undefined:buildComparison(subject,{fit,pilot,mountId,counter,stats:skillRows,counterName,training:true}),
    details:auxiliaryReactor||installed&&!fit?[]:detailGroups(subject,fit,pilot),
    reqs:requirements(subject,{fit,pilot,mountId,testMode,installed}),
    price,priceNote,
    about:{origin,acquisition:subject.item.acquisition,
      quote:quoteOf(subject),
      description:(subject.grade==='unique'&&(subject.outfit?.uniqueDescription??subject.def?.uniqueDescription))||subject.item.description||subject.outfit?.description||subject.def?.description||subject.round?.description||''},
  };
}

// The one-line label a list tile shows under the grade-coloured name, for example "Drive · +0.06 top speed".
// `figure` is the first core stat with its label; for a weapon that is its damage per second, as fitted and with the pilot's skills.
export function tileModel(item,{pilot,fit}={}){
  const subject=cardSubject(item);
  if(!subject)return {gradeLabel:'Common',grade:'regular',name:item?.name??''};
  const count=subject.elite?boostLines(subject).length:subject.item.affixes?.length??subject.outfit?.affixes?.length??1;
  // A Rare with extra boosts reads "Twin-grid pulse cannon · 3 boosts" under its name; otherwise the main boost, for example "+3 damage".
  const roll=subject.elite?.boost??(subject.grade==='rare'&&count>1&&subject.outfit?.baseName?subject.outfit.baseName+' · '+count+' boosts':rollLine(subject.item,subject.outfit??subject.def)[0]);
  const weapon=subject.kind==='weapon',lead=profile=>coreStats(subject,fit,undefined,profile).find(row=>!weapon||row.key==='dps');
  const first=lead(),trained=weapon&&pilot?lead(trainedWeapon(weapons[subject.outfit.weapon],pilot)):first;
  const figure=first&&{key:first.key,label:first.label,unit:first.unit,num:fmt(first.value,first.decimals),skillNum:fmt(trained.value,trained.decimals),value:first.value,skillValue:trained.value};
  return {grade:subject.grade,gradeLabel:GRADES[subject.grade],name:subject.name,boosts:count,
    weapon,figure,title:subject.name+(subject.grade==='regular'?'':' · '+GRADES[subject.grade]),type:typeNames[subject.kind]??'Outfit',roll};
}
