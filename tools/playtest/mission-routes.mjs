// Which answers to give so that every fork of a mission is taken once. A route: {answers, given, targets}: the labels a player prefers,
// what an earlier mission would have left behind (a flag, a word, a compact), and the answers it is there for.
const ENDS=new Set(['success','failure']);
/** Every answer that can be given at a fork: [{node,title,id,label,forks,when}]. `forks` is how many answers that scene has. */
export const answersOf=definition=>Object.entries(definition.nodes).flatMap(([node,row])=>(row.choices??[]).map(choice=>({node,title:row.title,id:choice.id,label:choice.label,forks:row.choices.length,when:choice.when})));
export const forkAnswers=definition=>answersOf(definition).filter(row=>row.forks>1);
const keyOf=row=>row.node+'/'+row.id;

/** Where a node can lead: [{to,label?,id?,when?}]. Failing comes last, because a route is planned for a player who does the job. */
export function edgesOf(definition,name){
  const node=definition.nodes[name];if(!node)return [];
  const branch=row=>({to:row.next,when:row.when??(row.cause?{cause:row.cause}:undefined)});
  return [...(node.choices??[]).map(choice=>({to:choice.next,label:choice.label,id:choice.id,when:choice.when})),...(node.onSuccess?[{to:node.onSuccess}]:[]),...(node.branches??[]).map(branch),
    ...(node.onDisabled?[{to:node.onDisabled}]:[]),...(node.failureBranches??[]).map(branch),...(node.onFailure?[{to:node.onFailure}]:[])];
}
/** The condition in words, for the evidence page. */
export function say(test){
  if(!test)return '';
  if(test.all)return test.all.map(say).join(' and ');if(test.any)return '('+test.any.map(say).join(' or ')+')';if(test.not)return 'not ('+say(test.not)+')';
  if(test.word)return `the word “${test.word}”, heard in a bar`;if(test.flag)return `${test.flag} is ${test.equals}`;if(test.compact)return `a compact with the ${test.compact} patron`;
  return JSON.stringify(test).replace(/[{}"]/g,'').replaceAll(':',' ');
}
/** What a condition takes: `given` before the start, `answers` earlier in this mission, or neither, when only the play decides it. */
export function needsOf(definition,test){
  if(!test||test.not)return [];
  if(test.all)return test.all.flatMap(child=>needsOf(definition,child));if(test.any)return needsOf(definition,test.any[0]);
  if(test.word||test.compact)return [{given:test}];
  if(!test.flag)return [];
  const sets=list=>(list??[]).some(row=>row.type==='flag'&&row.key===test.flag&&row.value===test.equals);
  for(const [node,row] of Object.entries(definition.nodes)){
    const choice=row.choices?.find(choice=>sets(choice.effects));if(choice)return [{answer:{node,label:choice.label}}];
    if(sets(row.enter)||[...(row.branches??[]),...(row.failureBranches??[])].some(branch=>sets(branch.effects)))return [];
  }
  return [{given:test}];
}
export function pathTo(definition,found,from=definition.start){
  // The way without conditions first, however long; then any way.
  for(const any of [false,true]){
    const queue=[[from,[]]],seen=new Set([from]);
    while(queue.length){
      const [name,path]=queue.shift();
      for(const edge of edgesOf(definition,name)){
        if(edge.when&&!any)continue;
        const next=[...path,{node:name,...edge}];if(found({node:name,...edge}))return next;
        if(!ENDS.has(edge.to)&&!seen.has(edge.to)){seen.add(edge.to);queue.push([edge.to,next]);}
      }
    }
  }
  return null;
}
/** What must hold for an answer to be offered, in words: its own condition and those on the way to its scene. */
export function conditionOf(definition,row){
  const path=pathTo(definition,edge=>edge.id&&keyOf(edge)===keyOf(row));
  return path?[...new Set(path.map(edge=>say(edge.when)).filter(Boolean))].join('; '):'no way leads to this scene';
}
/** A route for each answer not yet in `taken` (a set of node/id), and as few of them as a simple search finds. */
export function planRoutes(definition,taken=new Set(),most=16){
  const left=new Set(forkAnswers(definition).map(keyOf).filter(key=>!taken.has(key))),routes=[];
  while(left.size&&routes.length<most){
    let at=definition.start;const path=[],walked=new Set(),given=[],first=new Map(),targets=[];
    // Goes to the nearest answer not taken, then on from there to the next, until the mission ends.
    for(let step=0;step<30;step++){
      const leg=pathTo(definition,edge=>edge.id&&left.has(keyOf(edge))&&!walked.has(edge.node),at);if(!leg)break;
      const wants=leg.flatMap(edge=>needsOf(definition,edge.when));
      // One pilot cannot have done a thing and not done it: the rest is for another route.
      if(path.length&&wants.some(({given:one,answer})=>one?given.some(row=>row.flag===one.flag&&row.compact&&row.compact!==one.compact||row.flag&&row.flag===one.flag&&row.equals!==one.equals):first.has(answer.node)&&first.get(answer.node)!==answer.label))break;
      for(const {given:one,answer} of wants)if(one)given.push(one);else first.set(answer.node,answer.label);
      path.push(...leg);for(const edge of leg){walked.add(edge.node);if(edge.id&&left.delete(keyOf(edge)))targets.push(keyOf(edge));}
      at=leg.at(-1).to;if(ENDS.has(at))break;
    }
    if(!path.length)break; // what is left cannot be reached from the start
    routes.push({answers:[...first.values(),...path.filter(edge=>edge.label&&!(first.has(edge.node)&&first.get(edge.node)!==edge.label)).map(edge=>edge.label)],given,targets});
  }
  routes.sort((a,b)=>a.given.length-b.given.length); // the plain start first
  return {routes,unreachable:[...left].map(key=>({key,condition:conditionOf(definition,{node:key.split('/')[0],id:key.split('/')[1]})}))};
}
