// A contract as a pilot of one level sees and flies it. When a named captain leads the pack at that level (combat-rank-scaling.mjs), the
// bounty text replaces the title, the reason and the job, and the hail of the raiders' leader is the captain's own. The board and the run both use this.
import {bountyAt} from './combat-rank-scaling.mjs';

export const RAIDER_TAUNT='raider-taunt';// the hail the captain takes over
export function contractEdition(definition,level){
  if(!definition?.contract?.bounty||!bountyAt(definition,level))return definition;
  const {title,premise,job,topic}=definition.contract.bounty,{captain}=definition.contract;
  const nodes=Object.fromEntries(Object.entries(definition.nodes).map(([id,node])=>[id,node.hails?.some(hail=>hail.id===RAIDER_TAUNT)
    ?{...node,hails:node.hails.map(hail=>hail.id===RAIDER_TAUNT?{...hail,text:captain.taunt}:hail)}:node]));
  return {...definition,title,premise,...(topic&&{contract:{...definition.contract,topic}}),brief:{...definition.brief,job},nodes};
}
