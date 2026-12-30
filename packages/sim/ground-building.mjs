// Buildings on a planet that can be shot at: mission entities of the hulls below, for a target on the ground or for homes that need defending.
// `ground-building` has no model of its own: the landing site draws the place (apps/client/ground-sites.js) and the entity stands inside it.
// `signal-mast`, `ground-house`, `roof-lamp` (a signal) and `rescue-roof` (the people on a roof, with a lift for the ship above them) are drawn, upright on their ground (apps/client/ground-structures.js). They never move, answer, are disabled or boarded, and the planet does not push them out.
//
// A spawn's ship spec may carry `district: {portId, districtId}`: the building stands for that district of the landing site (ground-districts.mjs).
// When it is destroyed the district burns, and burns out to a ruin when the run that lit it is over. The mission effect
// `{type:'district', portId, districtId, state}` sets a district without a building.
import {kiloGroundFrame} from './kilo-site.mjs';
import {landmarkPoint} from './mission-routes.mjs';
import {surfaceFrame} from './surface-points.mjs';
import {groundSites,setDistrict,siteDistricts} from './ground-districts.mjs';

const buildings=new Set(['ground-building','signal-mast','ground-house','rescue-roof','roof-lamp']);
export const isGroundBuilding=ship=>buildings.has(ship?.hullId);
/** The spawn effects of one group of buildings at a landing site. `rows` are {name, x, z, up?, hullId?, districtId?, ...ship fields}; x and z are metres
 * in the site's own axes (site-layouts.mjs), `up` is how high the middle of the building is. */
export function buildingSpawns(group,portId,rows,extra={}){
  const {systemId}=groundSites[portId],{ground,up:out}=surfaceFrame(systemId,landmarkPoint(systemId,portId));
  return rows.map(({name,x:east,z:north,up=14,hullId='ground-building',districtId,...ship},index)=>({type:'spawn',group,systemId,
    position:ground(east,north).map((value,axis)=>Math.round((value+out[axis]*up)*10)/10),hostile:false,hold:true,...(index&&{join:true}),...extra,
    ships:[{hullId,name,role:'building',...(districtId&&{district:{portId,districtId}}),...ship}]}));
}
export const districtProblem=(portId,id)=>!Object.hasOwn(groundSites,portId)||!siteDistricts(portId).some(row=>row.id===id)?'unknown district '+portId+' '+id:undefined;

/** A new mission entity becomes a building at exactly `position`, upright. */
export function raiseBuilding(ship,[x,y,z],spec){
  const {yaw,pitch,roll}=kiloGroundFrame({x,y,z});
  Object.assign(ship,{x,y,z,yaw,pitch,roll,vx:0,vy:0,vz:0,speed:0,grounded:true,missionHold:true,missionAnchored:true,boardable:false,canDisable:false,silent:true,...(spec.district&&{district:{...spec.district}})});
}
const light=(graph,run,{portId,districtId})=>{
  if(setDistrict(graph,portId,districtId,'burning'))(run.lit??={})[portId+':'+districtId]=true;
};
export function applyDistrict(graph,run,effect){
  if(effect.state==='burning')light(graph,run,effect);else setDistrict(graph,effect.portId,effect.districtId,effect.state);
}
/** A building of a district was destroyed. */
export function buildingLost(graph,run,ship){
  if(ship.district&&!ship.districtLost){ship.districtLost=true;light(graph,run,ship.district);}
}
/** A recorded fire lasts as long as the run that lit it: with no such run under way, the district is a ruin. */
export function burnOut(graph){
  for(const [portId,rows] of Object.entries(graph?.groundWorks??{}))for(const [id,row] of Object.entries(rows))
    if(row.state==='burning'&&!graph.runs?.some(run=>run.stage==='active'&&run.lit?.[portId+':'+id]))setDistrict(graph,portId,id,'ruined');
}
