import {standingOf,standingBand,standingTitle,thresholds} from './faction-standing.mjs';
import {commercialRates} from './commercial-rates.mjs';

// Additional stock at a participating dealer. No licence, permit or availability override.
export const suppliers=Object.freeze({
  narn:{name:'Narn',item:'regimePlating',label:'Regime laminated armor',port:'station',where:'Babylon 5'},
  centauri:{name:'Centauri',item:'houseDrive',label:'House transit drive',port:'station',where:'Babylon 5'},
  minbari:{name:'Minbari',item:'latticeShield',label:'Crystal-lattice shield',port:'station',where:'Babylon 5'},
  drazi:{name:'Drazi',item:'gimbalJets',label:'Kestrel Gimbal Cluster',port:'zhabar-port',where:'Zhabar'},
  earth:{name:'Earth Alliance',item:'defenseLaser',label:'Guardian point defense',port:'sol-port',where:'Sol'},
  civilian:{name:'Civilian',item:'pivotJets',label:'Dockhand Pivot Jets',port:'station',where:'Babylon 5'},
  ranger:{name:'Rangers',item:'listeningArray',label:'Deep-watch listening array',port:'station',where:'Babylon 5'}
});
const friendly={
  narn:['narn-port','ablativePlating'],centauri:['centauri_prime-port','lightLauncher'],
  minbari:['minbar-port','gateScanner'],drazi:['zhabar-port','vernierJets'],
  earth:['sol-port','defenseMinigun'],civilian:['harbor','gimbalJets'],ranger:['minbar-port','defenseLaser']
};
export const sponsoredStock=Object.entries(suppliers).flatMap(([faction,s])=>{
  const [port,item]=friendly[faction];
  return [{faction,port,item,required:thresholds.friendly},{faction,port:s.port,item:s.item,required:thresholds.trusted}];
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
const homeDealer={earth:'Sol',centauri:'Centauri Prime',narn:'Narn',minbari:'Minbar',drazi:'Zhabar',ranger:'Minbar',civilian:'New Harbor'};
export function standingGuide(id,points){
  const supplier=suppliers[id];
  if(!supplier)return '';
  const band=standingBand(points),navy=id!=='civilian'&&id!=='ranger';
  const stock=supplier.label+' at '+supplier.where;
  const title=standingTitle(points);
  const notes=[title[0].toUpperCase()+title.slice(1)];
  if(points<=-90)notes.push('Bounty hunters in open space');
  if(points>=90)notes.push((points>=100?'Unique honor and Rare requisition':'Rare requisition')+' at '+homeDealer[id]);
  if(navy){
    if(band==='enemy')notes.push('Long pursuit and docking restrictions');
    if(band==='hostile')notes.push('Expect interception');
    if(band==='suspicious')notes.push('Patrol scrutiny');
    if(points>=thresholds.trusted)notes.push('Rival patrols may attack');
    if(points>=thresholds.ally)notes.push('Escort eligible');
  }
  if(id==='civilian'&&(points>=thresholds.friendly||points<=thresholds.suspicious))
    notes.push('Union repairs '+(commercialRates(points).service>0?'−':'+')+Math.abs(commercialRates(points).service)+'%');
  if(points<0)notes.push('Eligible for reconciliation');
  if(points>=thresholds.trusted)notes.push(stock);
  else if(points>=0)notes.push('At +40 · '+stock);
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
    const lost=from>=thresholds.trusted&&to<thresholds.trusted?' · Lost dealer access to '+s.label+' at '+s.where:'';
    lines.push('Standing · '+s.name+' '+signed(from)+' → '+signed(to)+' · '+standingGuide(id,to)+lost);
  }
  return lines;
}
