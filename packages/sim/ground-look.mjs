import groundLooks from '../../content/systems/ground-looks.json' with {type:'json'};
import {arrivalOf,districtServiceOpen,districtView} from './ground-districts.mjs';

// How a planet landing site looks when the campaign has changed it. content/systems/ground-looks.json holds one row per change:
// {portId, systemId, flag?, equals?, minYear?, look, arrivalReport?}. The first row that holds (its campaign flag has that value, and the year has
// come) is the site's look. It is sent as `groundLook` {portId, look?, arrivalReport?, districts?} to pilots in that system (the report replaces the
// port's own words on landing); a site that nothing has changed sends nothing. The client draws it (apps/client/ground-sites.js).
//   burning   on fire now
//   ruined    the fires are out and the place is broken; its districts can be rebuilt (ground-districts.mjs)
//   occupied  ruined, and held by somebody else: nothing can be rebuilt yet
//   farmed    whole, with its fields sown
export const GROUND_LOOKS=Object.freeze(['burning','ruined','occupied','farmed']);
const holds=(row,graph)=>(row.flag===undefined||graph.flags?.[row.flag]===row.equals)&&(row.minYear===undefined||graph.year>=row.minYear);
export const groundLookRow=(graph,systemId)=>graph?groundLooks.find(row=>row.systemId===systemId&&holds(row,graph)):undefined;
export function groundLookView(region,world){
  const graph=region.missionGraph;
  if(!graph)return null;
  const row=groundLookRow(graph,world.systemId),districts=districtView(graph,world.systemId,row);
  if(!row&&!districts)return null;
  const portId=row?.portId??districts.portId,arrivalReport=arrivalOf(districts)??row?.arrivalReport;
  return {groundLook:{portId,...(row&&{look:row.look}),...(arrivalReport&&{arrivalReport}),...(districts&&{districts:districts.rows})}};
}
// The look of one site for a snapshot's `groundLook`; undefined without a site, without a look, or for another site.
export const lookOf=(site,groundLook)=>site&&groundLook?.portId===site.id?groundLook.look:undefined;
// The words shown to a pilot who has landed: the look's own where it has them, else the port's.
export const arrivalReportOf=(port,groundLook)=>(groundLook?.portId===port?.id&&groundLook.arrivalReport)||port?.arrivalReport;
/** A port with the services that are open there now. Those of a landing site's districts open when the district stands (ground-districts.mjs);
 *  `groundLook` is the snapshot's, or `groundLookOf(graph, systemId)`. Every other port comes back as it is. */
export function openPort(port,groundLook){
  const closed=Object.keys(port?.services??{}).filter(service=>!districtServiceOpen(groundLook?.portId===port.id?groundLook.districts:undefined,port.id,service));
  return closed.length?{...port,services:Object.fromEntries(Object.entries(port.services).filter(([service])=>!closed.includes(service)))}:port;
}
export const groundLookOf=(graph,systemId)=>groundLookView({missionGraph:graph},{systemId})?.groundLook;
export {groundLooks};
