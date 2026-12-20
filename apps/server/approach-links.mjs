import {patronRoadOpen,travelAuthorized} from '../../packages/sim/location-access.mjs';
import {systemNames} from '../../packages/sim/galaxy-sortie.mjs';

// Private-system approach edges the pilot may use to reach a permit-gated target; they extend the star chart.
// A homeworld road closed by the ancients' departure (location-access.mjs) is not drawn.
export function approachLinks(region,target,account) {
  if(!target?.permit || !patronRoadOpen(region.missionGraph,target.permit))return [];
  const queue=[{world:target,path:[]}],seen=new Set([target.systemId]);
  for(const {world,path} of queue) {
    for(const link of world.privateLinks || []) {
      const next=region.get(link.destination);
      if(!next || seen.has(next.systemId) || !travelAuthorized(region.missionGraph,account,next.permit))continue;
      const edges=[...path,{from:next.systemId,to:world.systemId,fromName:next.name || systemNames[next.systemId],toName:world.name}];
      if(!next.permit)return edges;
      seen.add(next.systemId);queue.push({world:next,path:edges});
    }
  }
  return [];
}
