export const failureEdges=node=>(node.failureBranches??[]).map(entry=>entry.next);
export const missionEdges=node=>[node.onSuccess,node.onFailure,node.onDisabled,...failureEdges(node),
  ...(node.choices??[]).map(entry=>entry.next),...(node.branches??[]).map(entry=>entry.next)].filter(Boolean);

export function validateMissionEdges(definition,terminals,fail){
  const visiting=new Set(),finished=new Set();
  function noCycle(id){
    if(terminals.has(id)||finished.has(id))return;
    if(visiting.has(id))fail('cycles are unsupported in V1');
    visiting.add(id);const node=definition.nodes[id];
    for(const next of missionEdges(node))noCycle(next);
    visiting.delete(id);finished.add(id);
  }
  noCycle(definition.start);
  const visited=new Set(),queue=[definition.start];let terminal=false;
  while(queue.length){
    const id=queue.shift();if(terminals.has(id)){terminal=true;continue;}if(visited.has(id))continue;visited.add(id);
    const node=definition.nodes[id];queue.push(...missionEdges(node));
  }
  if(!terminal||visited.size!==Object.keys(definition.nodes).length)fail('unreachable nodes or terminal '+definition.id);
  function canFinish(id,path=new Set()){
    if(terminals.has(id))return true;
    if(path.has(id))return false;
    const node=definition.nodes[id],nextPath=new Set([...path,id]);
    return missionEdges(node).some(next=>canFinish(next,nextPath));
  }
  for(const id of visited)if(!canFinish(id))fail('nonterminating graph branch '+id);
}
