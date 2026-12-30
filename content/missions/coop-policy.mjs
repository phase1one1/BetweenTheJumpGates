import {globalResourceFootprint} from '../../packages/sim/mission-resources.mjs';
import {sceneOf} from '../../packages/sim/mission-offers.mjs';
// Reviewed v2 policy metadata. Legacy saved definitions remain pinned unchanged.
const atCompletion=()=>({kind:'atCompletion'});
const fallback=(systemId,portId)=>systemId==='epsilon'?{systemId:'epsilon',portId:portId==='station'?'surface':'station'}:
  systemId==='new_harbor'?{systemId:'new_harbor',portId:portId==='harbor'?'harbor-surface':'harbor'}:{systemId:'epsilon',portId:'station'};
const dock=(systemId,portId)=>({kind:'dock',systemId,portId,fallback:fallback(systemId,portId)});
// The payout place is derived from the mission itself (owner 2026-12-04), never hand-written: a terminal choice node pays at the berth where
// its scene plays (a landing scene or a debrief) or where it ends (a comms scene), and a terminal dock, deliver or smuggle node pays at its port.
// A compact is one pilot's own scene, played while that pilot is docked at the broker's berth, so it settles at once: a dock finish would only
// leave every other online seat an empty claim to collect at a berth they never visited, and the run could never compact.
function derivedFinish(definition){
 const finish={};
 for(const [id,node] of Object.entries(definition.nodes)){
  if(!(node.onSuccess==='success'||(node.choices??[]).some(c=>c.next==='success')||(node.branches??[]).some(b=>b.next==='success')))continue;
  const o=node.objective;
  if(definition.kind==='compact')finish[id]=atCompletion();
  else if(o.type==='choice'){const scene=sceneOf(definition,id);finish[id]=scene.kind==='landing'?dock(scene.systemId,scene.portId):atCompletion();}
  else if((o.type==='dock'||o.type==='deliver'||o.type==='smuggle'||o.type==='supply')&&o.portId)finish[id]=dock(o.systemId,o.portId);
  else finish[id]=atCompletion();
 }
 return finish;
}
export function applyCoopPolicy(definition){
 // A compact scene is each pilot's own (its own key, so two pilots' broker scenes never block each other's story).
 let key=definition.kind==='campaign'?'campaign':definition.kind==='compact'?definition.id:definition.id.startsWith('telepath-')?'telepath':definition.id.startsWith('culture-')?'culture':definition.id.startsWith('side-')?'side':'work';
 const finish=derivedFinish(definition);if(!Object.keys(finish).length)throw Error('No terminal success node to pay out '+definition.id);
 const resources=globalResourceFootprint(definition);reserveFinishSites(resources,finish);
 return {...definition,version:definition.version+1,policyVersion:2,concurrencyKey:key,resources,completion:{success:finish,failure:atCompletion()}};
}
function reserveFinishSites(resources,finish){
 const reads=new Set(resources.reads);function visit(f){if(f.kind==='dock'){reads.add('site:'+f.systemId+':'+f.portId);reads.add('site:'+f.fallback.systemId+':'+f.fallback.portId);}else if(f.kind==='byPreviousNode')Object.values(f.options).forEach(visit);}
 Object.values(finish).forEach(visit);resources.reads=[...reads].sort();
}
const endsInSuccess=node=>[node.onSuccess,node.onFailure,...[...node.choices??[],...node.branches??[],...node.failureBranches??[]].map(row=>row.next)].includes('success');
export function applyGeneratedCoopPolicy(definition){
 const base='contract-'+(/^contract-([a-z]+)/.exec(definition.id)?.[1]??'');let finish;
 if(['contract-intercept','contract-strike','contract-favour','contract-observation','contract-operation','contract-defence'].includes(base))finish=Object.fromEntries(Object.entries(definition.nodes).filter(([,node])=>endsInSuccess(node)).map(([id])=>[id,atCompletion()]));
 else if(base==='contract-convoy')finish=Object.fromEntries(Object.entries(definition.nodes).filter(([,node])=>node.onSuccess==='success').map(([id])=>[id,atCompletion()]));// the last leg of the gate route
 else if(base==='contract-recovery')finish={file:dock(definition.contact.systemId,definition.contact.portId)};
 else if(base==='contract-delivery'){const o=definition.nodes.carry.objective;finish={carry:dock(o.systemId,o.portId)};}
 else if(base==='contract-supply'){const o=definition.nodes.supply.objective;finish={supply:dock(o.systemId,o.portId)};}
 else throw Error('Unknown generated coop policy '+base);
 const resources=globalResourceFootprint(definition);reserveFinishSites(resources,finish);
 return {...definition,version:definition.version+1,policyVersion:2,concurrencyKey:'work',resources,completion:{success:finish,failure:atCompletion()}};
}
