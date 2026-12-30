// "Your compact": a pure view-model of what a personal permit gives, built from the live data (never hand-written lists):
//  - the road: restricted-system rows (compact-routes.mjs, the same rows the server builds its worlds from)
//  - permit equipment and ships: outfit catalogue entries with `permit`, plus the Vorlon fighter and the technomage transport
//  - the service fit: flight-equipment loadouts whose `requiredEarned` is the permit's fit (service-fit.mjs)
//  - the compact Uniques: catalogue tier Unique with the permit (boarding drops, loot-sources.mjs)
//  - the patron's expectations: story missions with a branch on the compact (mission definitions)
//  - the price of breaking it (compact-break.mjs)
// The same facts feed the Pilot screen panel, the broker's "About the compact" topic and the signing and breaking cards.
import {routeOfPermit} from './compact-routes.mjs';
import {catalogItems} from './systems-stock.mjs';
import {flightLoadouts,shipSales} from './flight-content.mjs';
import {serviceFitSource} from './service-fit.mjs';
import {outfitSellable} from './ship-shop.mjs';
import {systemNames} from './galaxy-sortie.mjs';
import {rangerQualified} from './white-star.mjs';

export const permitNames=Object.freeze({vorlon:'Vorlon compact',shadow:'Shadow compact',haven:'Technomage haven authorization'});
const patronNames={vorlon:'the Vorlons',shadow:'Mr Morden’s associates',haven:'the technomages'};
const brokers={vorlon:'Kosh',shadow:'Morden'};
// Who speaks for the patron now: after Kosh's death Neris Quill does (the same gate as her scenes, content/missions/chapter2.mjs).
const brokerOf=(permit,{year=2258,flags={}})=>permit==='vorlon'&&(flags['canon.koshDead']===true||year>=2261)?'Neris Quill':brokers[permit]??null;
const fitIds={vorlon:'vorlon-service-fit',shadow:'shadow-service-fit',haven:'mage-service-fit'};
const cap=text=>text.charAt(0).toUpperCase()+text.slice(1).replace(/-/g,' ');

// A compact scene (`kind:'compact'`) is a conversation, not a mission. Its role comes from its own gate: a signing offer needs no
// compact yet (requirements.compact 'none'); a break scene needs the patron's compact.
export const compactRole=definition=>definition?.kind!=='compact'?null:definition.requirements?.compact==='none'?'sign':'break';
export function compactPatron(definition){
  if(definition?.kind!=='compact')return null;
  if(definition.requirements?.compact&&definition.requirements.compact!=='none')return definition.requirements.compact;
  for(const node of Object.values(definition.nodes??{}))for(const choice of node.choices??[])for(const effect of choice.effects??[])if(effect.type==='permit')return effect.permit;
  return null;
}
// What a finished compact scene did: 'signed' (a permit effect was chosen), 'broken' (breakCompact was chosen) or null (nothing changed).
export function compactOutcome(definition,history){
  if(definition?.kind!=='compact')return null;
  for(const event of history??[]){
    if(!event.choice)continue;
    for(const node of Object.values(definition.nodes??{})){
      const choice=(node.choices??[]).find(entry=>entry.id===event.choice);
      if(!choice)continue;
      for(const effect of choice.effects??[]){
        if(effect.type==='permit')return {action:'signed',permit:effect.permit};
        if(effect.type==='breakCompact')return {action:'broken',permit:compactPatron(definition)};
      }
    }
  }
  return null;
}
// Does a predicate (any nesting of all / any / not) test the compact against this patron?
const testsCompact=(value,patron)=>value&&typeof value==='object'&&(value.compact===patron||Object.values(value).some(child=>testsCompact(child,patron)));
// The story missions a patron calls on you for: campaign definitions with a node branch on the compact.
export function patronMissions(definitions,patron){
  return definitions.filter(definition=>definition.kind!=='compact'&&definition.chapter!==undefined&&
    Object.values(definition.nodes??{}).some(node=>(node.branches??[]).some(branch=>testsCompact(branch.when,patron))))
    .map(definition=>({id:definition.id,title:definition.title,chapter:definition.chapter}));
}

// The Rangers withdraw a White Star commission from a pilot who signs the Shadow compact (ship-shop.mjs withdrawRangerCommission).
export const rangerWithdrawalText='The Rangers withdraw your commission: the White Star returns to them (at your next dock, if you are flying it), and the Minbar claim and Minbari hull licence go with it.';
// A note for a choice button, said before the choice is made: a qualified Ranger (or one who already claimed the White Star) is told
// that signing the Shadow compact costs the commission. '' for everyone else.
export function compactChoiceNote(choice,account){
  const signsShadow=(choice?.effects??[]).some(effect=>effect?.type==='permit'&&effect.permit==='shadow');
  if(!signsShadow||!account||account.rangerCommissionWithdrawn===true||!(rangerQualified(account)||account.rangerCommissionClaimed))return '';
  return 'You are a Ranger. '+rangerWithdrawalText;
}
// Everything a permit gives, whoever holds it. `definitions` is the mission catalogue (content/missions); `resolved` the finished mission ids;
// `departed` is true once the ancients have left (location-access.mjs patronsDeparted): the Vorlon and Shadow roads are then closed.
export function permitFacts(permit,{definitions=[],resolved=[],departed=false,year,flags}={}){
  const road=routeOfPermit(permit),broker=brokerOf(permit,{year,flags});
  if(!road.length)return null;
  const portNames=new Map(['vorlon','shadow','haven'].flatMap(id=>routeOfPermit(id)).map(step=>[step.portId,step.portName]));
  const destination=road.at(-1),origin=road[0];
  // Only what an Outfitter can sell is listed with a price and a berth (the shop's own rule); Uniques are drops, shown in `uniques`.
  const gear=catalogItems.filter(item=>item.permit===permit&&outfitSellable(item)).map(item=>({id:item.id,name:item.name,category:item.category,tier:item.tier,price:item.price,ports:(item.ports??[]).map(id=>({portId:id,name:portNames.get(id)??id}))}));
  // Ships come from the real sales (a Shadow fighter sale with permit 'shadow' appears here with no change): one row per berth.
  const ships=shipSales.filter(sale=>sale.permit===permit&&!sale.commissionOnly).flatMap(sale=>(sale.ports?.length?sale.ports:[road.at(-1).portId])
    .map(portId=>({hullId:sale.hullId,name:sale.name??sale.hullId,price:sale.price,portId,portName:portNames.get(portId)??portId})));
  const fits=flightLoadouts.filter(loadout=>loadout.requiredEarned===fitIds[permit]).map(loadout=>({id:loadout.id,name:loadout.name,hull:cap(loadout.hullId)}));
  const uniques=catalogItems.filter(item=>item.tier==='Unique'&&item.permit===permit).map(item=>item.name);
  const missions=permit==='haven'?[]:patronMissions(definitions,permit).map(row=>({...row,done:resolved.includes(row.id)}));
  return {permit,name:permitNames[permit],patron:patronNames[permit],broker,
    road:{...(permit!=='haven'&&{closes:true,closed:departed===true}),from:{systemId:origin.from,name:systemNames[origin.from]??origin.from},steps:road.map(step=>({systemId:step.systemId,name:step.name})),destination:{systemId:destination.systemId,name:destination.name,portId:destination.portId,portName:destination.portName}},
    gear,ships,fits,fitSource:serviceFitSource(fitIds[permit])?.where??null,uniques,missions,canBreak:permit!=='haven',
    breakCost:permit==='haven'?null:['Withdraws its permit equipment, fitted or stored.','Closes the road to '+destination.name+'.',(broker??'The patron')+' will remember.','A compact can be broken only once, and a broken compact is not offered again.']};
}

const fitText=fits=>fits.length<=2?fits.map(fit=>fit.name+' (needs a '+fit.hull+' hull)').join(', ')+'.':fits.length+' whole-ship fits for the '+[...new Set(fits.map(fit=>fit.hull))].join(', ')+' hulls.';
const price=value=>Number.isFinite(value)?value.toLocaleString('en-US')+' cr':'';
// Plain rows for a card or panel: [{id,label,text}]. `facts` is permitFacts().
export function factRows(facts){
  if(!facts)return [];
  const rows=[];
  const route='From '+facts.road.from.name+': '+facts.road.steps.map(step=>step.name).join(' → ')+'.';
  rows.push({id:'road',label:'The road',text:facts.road.closed?route+' Closed: '+facts.patron+' have gone beyond the Rim. Your permit equipment and ships stay yours.'
    :route+' Open only to you.'+(facts.road.closes?' It may not stay open for good.':'')});
  const gear=[...facts.gear.map(item=>item.name+' · '+price(item.price)+' · '+item.ports.map(port=>port.name).join(', ')),...facts.ships.map(ship=>ship.name+' · '+price(ship.price)+' · '+ship.portName)];
  if(gear.length)rows.push({id:'gear',label:'Permit equipment',text:gear.join('; ')+'.'});
  if(facts.fits.length)rows.push({id:'fit',label:'Service fit',text:fitText(facts.fits)+' Done at any Outfitter that offers refits.'});
  if(facts.uniques.length)rows.push({id:'uniques',label:'Uniques',text:'Boarded and defeated ships can drop '+facts.uniques.join(', ')+'.'});
  return rows;
}

// The patron ended it (compact-break.mjs withdrawCompact): what the pilot reads at the berth and on the result screen.
export function withdrawalText(patron,{pending=false}={}){
  const who=cap(patronNames[patron]??'the patron');
  return pending?who+' have ended your compact. Its equipment and its road go at your next dock.'
    :who+' have ended your compact. Its equipment is withdrawn and its road is closed. Standard guns are fitted where a weapon was taken.';
}
// The pilot's own summary: {compact, haven, broken, brokenFrom, withdrawn}. Either section is null when not held; `withdrawn` lists the patrons
// who ended a compact themselves.
export function compactSummary(account,options={}){
  const patrons=account?.patrons??{};
  const compact=patrons.compact==='vorlon'||patrons.compact==='shadow'?permitFacts(patrons.compact,options):null;
  const haven=patrons.haven===true?permitFacts('haven',options):null;
  return {compact,haven,broken:patrons.broken===true,...(patrons.brokenFrom&&{brokenFrom:patrons.brokenFrom}),...(patrons.withdrawn?.length&&{withdrawn:[...patrons.withdrawn]})};
}

// The consequence card of the signing or breaking scene. action: 'signed' | 'broken'.
// `broker` (options): who heard the pilot break it, when that is not the patron's first broker (the scene's own contact).
export function compactCard(permit,action,options={}){
  const facts=permitFacts(permit,options),witness=options.broker??facts?.broker;
  if(!facts)return null;
  if(action==='broken')return {action,permit,title:'Compact broken',lead:'You broke the '+facts.name+'. Lost:',
    rows:[{id:'gear',label:'Permit equipment',text:'Every piece of '+facts.name+' equipment is gone from your hold and storage.'},{id:'road',label:'The road',text:'The road to '+facts.road.destination.name+' is closed to you.'},
      {id:'fit',label:'Service fit',text:'Its whole-ship fit ('+facts.fits.map(fit=>fit.name).join(', ')+') is closed.'},...(witness?[{id:'remember',label:'Remembered',text:witness+' will remember.'}]:[])]};
  return {action,permit,title:'Compact signed',lead:'You signed the '+facts.name+'. You now have:',rows:factRows(facts)};
}
