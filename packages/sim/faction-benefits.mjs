import {standingOf,standingBand,standingTitle,thresholds} from './faction-standing.mjs';
import {commercialRates} from './commercial-rates.mjs';

// Additional stock at a participating dealer. No licence, permit or availability override.
// `required`: a signature outfit opens at Friendly. Earth's and the Drazi's are on open sale at Babylon 5, so theirs stay at Trusted
// at home and a reserved Rare opens at Friendly instead (faction-dealer.mjs).
export const suppliers=Object.freeze({
  narn:{name:'Narn',item:'regimePlating',label:'Regime laminated armor',port:'station',where:'Babylon 5',required:thresholds.friendly},
  centauri:{name:'Centauri',item:'houseDrive',label:'House transit drive',port:'station',where:'Babylon 5',required:thresholds.friendly},
  minbari:{name:'Minbari',item:'latticeShield',label:'Crystal-lattice shield',port:'station',where:'Babylon 5',required:thresholds.friendly},
  drazi:{name:'Drazi',item:'gimbalJets',label:'Kestrel Gimbal Cluster',port:'zhabar-port',where:'Zhabar',required:thresholds.trusted},
  earth:{name:'Earth Alliance',item:'defenseLaser',label:'Guardian point defense',port:'sol-port',where:'Sol',required:thresholds.trusted},
  civilian:{name:'Civilian',item:'pivotJets',label:'Dockhand Pivot Jets',port:'station',where:'Babylon 5',required:thresholds.friendly},
  ranger:{name:'Rangers',item:'listeningArray',label:'Deep-watch listening array',port:'station',where:'Babylon 5',required:thresholds.friendly}
});
const friendly={
  narn:['narn-port','ablativePlating'],centauri:['centauri_prime-port','lightLauncher'],
  minbari:['minbar-port','gateScanner'],drazi:['zhabar-port','vernierJets'],
  earth:['sol-port','defenseMinigun'],civilian:['harbor','gimbalJets'],ranger:['minbar-port','defenseLaser']
};
export const sponsoredStock=Object.entries(suppliers).flatMap(([faction,s])=>{
  const [port,item]=friendly[faction];
  return [{faction,port,item,required:thresholds.friendly},{faction,port:s.port,item:s.item,required:s.required}];
});
const byLocation=new Map(sponsoredStock.map(s=>[s.port+'|'+s.item,s]));
export function sponsorFor(pilot,itemId){
  const row=byLocation.get(pilot.portId+'|'+itemId);
  if(row&&standingOf(pilot.account,row.faction)>=row.required)return suppliers[row.faction].name;
}

// Context selects the actual supplier. Legacy callers only get the three union berths.
// Apply after local charges, preserving test/free and unavailable services.
export function unionQuote(services,account,portId,context){
  const price=services.hangar?.repair;
  if(!context && !['station','harbor','spur'].includes(portId))return services;
  if(!Number.isFinite(price)||price<=0)return services;
  const percent=commercialRates(context?.points??standingOf(account,'civilian')).service;
  if(!percent)return services;
  return {...services,hangar:{...services.hangar,repair:Math.max(1,Math.round(price*(100-percent)/100)),unionDiscount:percent}};
}

const signed=n=>n>0?'+'+n:String(n);
export const homeDealer={earth:'Sol',centauri:'Centauri Prime',narn:'Narn',minbari:'Minbar',drazi:'Zhabar',ranger:'Minbar',civilian:'New Harbor'};
// What a navy or its dealers do to a pilot they distrust.
export function standingCautions(id,points){
  const notes=[],band=standingBand(points);
  if(points<=-10&&id!=='ranger')notes.push(points<=-90?'A fleet may come after you':points<=-60?'Warships may come after you':'Hunters may come after you');
  if(id!=='civilian'&&id!=='ranger'){
    if(band==='enemy')notes.push('Long pursuit and docking restrictions');
    if(band==='hostile')notes.push('Expect interception');
    if(band==='suspicious')notes.push('Patrol scrutiny');
  }
  return notes;
}
export function standingGuide(id,points){
  const supplier=suppliers[id];
  if(!supplier)return '';
  const navy=id!=='civilian'&&id!=='ranger';
  const stock=supplier.label+' at '+supplier.where;
  const title=standingTitle(points);
  const notes=[title[0].toUpperCase()+title.slice(1),...standingCautions(id,points)];
  if(points>=90)notes.push((points>=100?'Unique honor and Rare requisition':'Rare requisition')+' at '+homeDealer[id]);
  if(navy){
    if(points>=thresholds.trusted)notes.push('Rival patrols may attack');
    if(points>=thresholds.ally)notes.push('Escort eligible');
  }
  if(id==='civilian'&&(points>=thresholds.friendly||points<=thresholds.suspicious))
    notes.push('Union repairs '+(commercialRates(points).service>0?'−':'+')+Math.abs(commercialRates(points).service)+'%');
  if(points<0)notes.push('Eligible for reconciliation');
  if(points>=supplier.required)notes.push(stock);
  else if(points>=0)notes.push('At +'+supplier.required+' · '+stock);
  return notes.join(' · ');
}

// Store the threshold crossed in the existing journal text, so old decisions
// don't change meaning as standing moves again.
export function standingNotices(rows){
  const moves=new Map();
  for(const {faction,before,after} of rows){
    if(!Object.hasOwn(suppliers,faction)||!Number.isFinite(before)||!Number.isFinite(after))continue;
    moves.set(faction,{from:moves.get(faction)?.from??before,to:after});
  }
  const lines=[];
  for(const [id,{from,to}] of moves){
    if(standingTitle(from)===standingTitle(to))continue;
    const s=suppliers[id];
    const lost=from>=s.required&&to<s.required?' · Lost dealer access to '+s.label+' at '+s.where:'';
    lines.push('Standing · '+s.name+' '+signed(from)+' → '+signed(to)+' · '+standingGuide(id,to)+lost);
  }
  return lines;
}
