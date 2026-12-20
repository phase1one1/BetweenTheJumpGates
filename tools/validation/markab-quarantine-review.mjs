// Static graph review only; no world-state mutation, route authorization or gameplay.
export function assessQuarantineTopology(nodes,edges,start,quarantined) {
  if(!Array.isArray(nodes)||!Array.isArray(edges)||!nodes.every(Number.isInteger)||new Set(nodes).size!==nodes.length) throw new Error('Invalid nodes');
  const keys=new Set(nodes);
  if(!keys.has(start)||!keys.has(quarantined)||start===quarantined) throw new Error('Invalid endpoints');
  const graph=new Map(nodes.map(key=>[key,[]])), seenEdges=new Set();
  for(const edge of edges){
    if(!Array.isArray(edge)||edge.length!==2||!edge.every(x=>Number.isInteger(x)&&keys.has(x))||edge[0]===edge[1]) throw new Error('Invalid edge');
    const [a,b]=edge,key=[a,b].sort((x,y)=>x-y).join(':');
    if(seenEdges.has(key)) throw new Error('Duplicate edge');seenEdges.add(key);
    graph.get(a).push(b);graph.get(b).push(a);
  }
  function visit(blocked){
    const visited=new Set([start]),queue=[start];
    for(let i=0;i<queue.length;i++)for(const next of graph.get(queue[i])) if(next!==blocked&&!visited.has(next)){visited.add(next);queue.push(next);}
    return visited;
  }
  const baseline=visit(null),without=visit(quarantined);
  return {baselineReachable:baseline.size,quarantinedInitiallyReachable:baseline.has(quarantined),otherNewlyUnreachable:[...baseline].filter(n=>n!==quarantined&&!without.has(n)).sort((a,b)=>a-b)};
}
