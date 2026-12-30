import sites from '../../content/systems/ground-districts.json' with {type:'json'};
import commodities from '../../content/systems/commodities.json' with {type:'json'};
import {applyTransfer,commodityAboard} from './market-cargo.mjs';

// The districts of a planet landing site: parts of the place that can be damaged one by one and rebuilt by bringing goods.
// content/systems/ground-districts.json holds each site: {systemId, title, intro, faction, standing, pay, arrivals?, districts:[{id, name, x, z,
// radius, goods, service?, opens, done}]}; x and z are metres in the site's ground frame (kilo-site.mjs). `goods` is what a ruined district needs.
//
// A district is `whole`, `burning`, `ruined` or `repaired`. Its state is what the campaign has recorded for it, else what the site's look says
// (ground-look.mjs). Records are shared by every pilot of the campaign and live on the mission graph, additive:
//   graph.groundWorks = {[portId]: {[districtId]: {state?, given?: {[commodityId]: n}}}}
// So the list never grows past the districts in the content.
export const DISTRICT_STATES=Object.freeze(['whole','burning','ruined','repaired']);
export const groundSites=sites;
export const siteDistricts=portId=>Object.hasOwn(sites,portId)?sites[portId].districts:[];
const recordOf=(graph,portId,id)=>graph?.groundWorks?.[portId]?.[id];
const fromLook={burning:'burning',ruined:'ruined',occupied:'ruined'};

export const districtState=(graph,portId,id,look)=>recordOf(graph,portId,id)?.state??fromLook[look]??'whole';
// What a ruined district still needs, as [commodityId, count] rows; empty once everything has come.
export function districtNeeds(graph,portId,district){
  const given=recordOf(graph,portId,district.id)?.given??{};
  return Object.entries(district.goods).map(([id,count])=>[id,Math.max(0,count-(given[id]??0))]).filter(([,count])=>count>0);
}
// Occupied ground, and ground still on fire, takes no building materials.
const canBuild=(look,state)=>state==='ruined'&&look!=='occupied'&&look!=='burning';

/** The snapshot rows of a system's site: {portId, rows:[{id, state, needs?}]}. Null where the campaign has left everything as it was. */
export function districtView(graph,systemId,look){
  const entry=Object.entries(sites).find(([,site])=>site.systemId===systemId);
  if(!entry)return null;
  const [portId,site]=entry,name=look?.portId===portId?look.look:undefined;
  const rows=site.districts.map(district=>{
    const state=districtState(graph,portId,district.id,name);
    return {id:district.id,state,...(canBuild(name,state)&&{needs:Object.fromEntries(districtNeeds(graph,portId,district))})};
  });
  return rows.every(row=>row.state==='whole')?null:{portId,look:name,rows};
}
// The words for a landing where the districts are being mended: one line for each number of them that stands again.
export function arrivalOf(view){
  if(!view||view.look==='occupied'||view.rows.some(row=>row.state==='burning'))return;
  return sites[view.portId].arrivals?.[view.rows.filter(row=>row.state!=='ruined').length];
}

/** What the campaign has recorded, without the deliveries still under way: for keys that must change when a district does. */
export const districtRecords=graph=>Object.entries(graph?.groundWorks??{}).map(([portId,rows])=>[portId,...Object.entries(rows).filter(([,row])=>row.state).map(([id,row])=>id+':'+row.state)]);

/** Whether a service of a landing site is open: one that belongs to a district opens when the district stands (whole or repaired). */
export function districtServiceOpen(rows,portId,service){
  const district=siteDistricts(portId).find(row=>row.service===service);
  if(!district)return true;
  return rows?.find(row=>row.id===district.id)?.state==='repaired';
}

/** Whether a port has services that wait for one of its districts: other systems must not count on them. */
export const waitsForDistricts=portId=>siteDistricts(portId).some(row=>row.service);

/** Record what happened to a district: `ruined` and `burning` undo earlier work on it, `whole` clears the record. */
export function setDistrict(graph,portId,id,state){
  if(!DISTRICT_STATES.includes(state)||!siteDistricts(portId).some(row=>row.id===id))return false;
  const works=(graph.groundWorks??={}),site=(works[portId]??={});
  if(state==='whole')delete site[id];else site[id]={state};
  return true;
}

/**
 * Hand goods over to a district: {action:'rebuild', districtId, commodityId, quantity}. Takes what is needed and aboard, pays the site's price
 * for each lot, and finishes the district when its last lot comes. Returns the receipt; undefined for another order.
 */
export function rebuildOrder(pilot,order,graph,look){
  if(order?.action!=='rebuild')return;
  const portId=pilot.portId,site=Object.hasOwn(sites,portId)?sites[portId]:undefined,district=site?.districts.find(row=>row.id===order.districtId);
  if(!district||!graph)return 'Nobody here is taking building supplies.';
  if(!canBuild(look,districtState(graph,portId,district.id,look)))return district.name+' does not need supplies now.';
  const id=order.commodityId,need=districtNeeds(graph,portId,district).find(row=>row[0]===id)?.[1]??0,account=pilot.account;
  const count=Math.min(need,commodityAboard(account,id));
  if(!Number.isSafeInteger(order.quantity)||order.quantity<1||order.quantity>count)return 'The delivery changed. Check what is still needed and what you have aboard.';
  applyTransfer({owner:account,line:{row:{id}},count:order.quantity},false,portId);
  const paid=order.quantity*site.pay[id];account.credits+=paid;
  const works=((graph.groundWorks??={})[portId]??={}),record=(works[district.id]??={}),given=(record.given??={});
  given[id]=(given[id]??0)+order.quantity;
  const text=commodities.goods[id].name+' × '+order.quantity+' handed over for '+paid+' cr.';
  if(districtNeeds(graph,portId,district).length)return text;
  works[district.id]={state:'repaired'};
  const standing=account.missionStanding??={},before=standing[site.faction]??0;
  standing[site.faction]=Math.min(100,before+site.standing);
  return text+' '+district.name+': rebuilt.'+(standing[site.faction]>before?' '+site.standingName+' standing +'+(standing[site.faction]-before)+' ('+standing[site.faction]+').':'');
}
