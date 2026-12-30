import {systemNames} from './galaxy-sortie.mjs';
import {landmarkPoint} from './mission-routes.mjs';
import {surfaceFrame} from './surface-points.mjs';
import {districtState,groundSites} from './ground-districts.mjs';
import {groundLookOf} from './ground-look.mjs';
import {buildingSpawns} from './ground-building.mjs';
import {seedRoll,seedShuffle} from './seed-roll.mjs';

// Settlements that raiders can attack: landing sites marked `raided` in ground-districts.json (true, or the look under which they are weak enough:
// Narn has no navy to spare once the Centauri have gone) with at least three districts standing. The contract is built in
// mission-contracts.mjs; a building that is lost leaves its district a ruin until somebody rebuilds it (ground-building.mjs).
export const WARDS=3;
const standing=(graph,portId,look)=>groundSites[portId].districts.filter(row=>row.building&&['whole','repaired'].includes(districtState(graph,portId,row.id,look)));
export function defendablePorts(graph,systemIds){
  return Object.entries(groundSites).filter(([portId,{systemId,raided}])=>{
    const row=groundLookOf(graph,systemId),look=row?.portId===portId?row.look:undefined;
    return systemIds.includes(systemId)&&(raided===true||!!raided&&raided===look)&&standing(graph,portId,look).length>=WARDS;
  }).map(([portId])=>portId);
}
/** Where the raiders come from and what they go for: {systemId, position, wards, names, place}. */
export function defencePlan(graph,portId,key){
  const {systemId}=groundSites[portId],row=groundLookOf(graph,systemId),{over}=surfaceFrame(systemId,landmarkPoint(systemId,portId)),turn=seedRoll(key+':from')*2*Math.PI;
  const wards=seedShuffle(standing(graph,portId,row?.portId===portId?row.look:undefined),key+':wards').slice(0,WARDS);
  return {systemId,place:groundSites[portId].place??systemNames[systemId],position:over(Math.sin(turn)*1500,1500,Math.cos(turn)*1500),names:wards.map(ward=>ward.name.replace(/^The /,'the ')),
    wards:buildingSpawns('buildings',portId,wards.map(ward=>({name:ward.name,districtId:ward.id,...ward.building,faction:'civilian',toughness:2})))};
}
