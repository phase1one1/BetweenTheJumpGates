// Local effects of finished contracts (mission design plan 4b). They live on the mission graph as
// graph.localEffects = [{type:'security'|'price',systemId,commodityId?,multiplier?,level?,untilEpoch}] and last until the contract
// epoch (graph.contractEpoch) reaches untilEpoch, or with `untilYear` instead until that campaign year is over. Pure data helpers; the market and the fleet code read them through these functions.
export const LOCAL_EFFECT_EPOCHS=3;
export const CONTRACTS_MIN_FOR_FAVOUR=3;
export const MAX_ACTIVE_CONTRACTS=2;
// Per-pilot memory: each finished contract counts for its issuer; the favour needs CONTRACTS_MIN_FOR_FAVOUR of them.
export function recordContractWork(account,definition,outcome){
  const issuer=definition?.contract?.issuer?.id;
  if(!issuer||outcome!=='success'||definition.contract.favour)return;
  const done=account.contractsDone??={};
  done[issuer]=(done[issuer]??0)+1;
}
export const contractsDone=(account,issuerId)=>account?.contractsDone?.[issuerId]??0;
export const MAX_SECURITY=3;

export const activeLocalEffects=graph=>(graph?.localEffects??[]).filter(effect=>
  (effect.untilYear!==undefined?effect.untilYear>=(graph?.year??2258):effect.untilEpoch>(graph?.contractEpoch??0)) && (effect.untilClock===undefined||effect.untilClock>(graph?.clock??0)));

// Losses and wins offset each other until each expires. Keep a patrol floor even at the worst level.
export function securityOf(graph,systemId){
  const total=activeLocalEffects(graph).reduce((sum,effect)=>effect.type==='security'&&effect.systemId===systemId?sum+(effect.level??1):sum,0);
  return Math.max(-MAX_SECURITY,Math.min(MAX_SECURITY,total));
}
// Price multiplier a finished supply or delivery contract leaves on one commodity in one system (1 when none).
export function localPriceMultiplier(graph,systemId,commodityId){
  return activeLocalEffects(graph).filter(effect=>effect.type==='price'&&effect.systemId===systemId&&effect.commodityId===commodityId)
    .reduce((product,effect)=>product*effect.multiplier,1);
}
// The mission effect {type:'security',systemId,level,until:'year'}: more patrols (or fewer) in one system for the rest of the campaign year.
export const securityEffectProblem=item=>!Number.isInteger(item?.level)||!item.level||Math.abs(item.level)>MAX_SECURITY?'security level must be a whole number from -'+MAX_SECURITY+' to '+MAX_SECURITY+', not 0'
  :item.until!=='year'?"security lasts until 'year'":null;
export function addLocalEffect(graph,{until,...effect},advance=1){
  const row={...effect,...(until==='year'?{untilYear:graph.year??2258}:{untilEpoch:(graph.contractEpoch??0)+advance+LOCAL_EFFECT_EPOCHS})};
  graph.localEffects=[...activeLocalEffects(graph),row].slice(-96);
  return row;
}

// Incidents leave one effect each. Later outcomes can renew the same local
// security or commodity, while unrelated supplies and contract effects remain.
export function recordIncidentEffect(graph,systemId,incident,effect,{refine=false}={}){
  if(!graph)return;
  const active=activeLocalEffects(graph);
  if(!refine&&active.some(row=>row.incident?.id===incident.id))return;
  graph.localEffects=active.filter(row=>!row.incident||(row.incident.id!==incident.id&&
    !(row.systemId===systemId&&row.type===effect.type&&row.commodityId===effect.commodityId&&
      (row.level===0)===(effect.level===0))));
  return addLocalEffect(graph,{...effect,systemId,untilClock:(graph.clock??0)+3600,incident},0);
}
// Contract weights of a system after security: patrol work rises by half a share per level, piracy falls by a third per level.
export function securityWeights(contracts,security=0){
  if(!security)return contracts;
  const out={...contracts};
  if(out.patrol!==undefined)out.patrol=Math.round(out.patrol*(1+(security<0 ? .2 : .5)*security));
  if(out.piracy!==undefined)out.piracy=Math.max(0,Math.round(out.piracy*(1-security/3)));
  if(out.smuggling!==undefined)out.smuggling=Math.max(0,Math.round(out.smuggling*(1-security/3)));
  return out;
}
export function effectText(effect,systemName){
  const time=effect.untilYear!==undefined?' until the year ends.':' for '+LOCAL_EFFECT_EPOCHS+' contract cycles.';
  if(effect.type==='security')return (effect.level<0?'Security fell in '+systemName+'. Expect fewer patrols':'Security raised in '+systemName+'. Expect more patrols')+time;
  if(effect.type==='price')return 'In '+systemName+', '+effect.commodityName+' costs about '+Math.round(Math.abs(1-effect.multiplier)*100)+'% '+(effect.multiplier>1?'more':'less')+time;
  return '';
}

// Only a resolved objective can hurt traffic. Quitting a contract at the terminal
// cannot manufacture a shortage or divert patrols. Story runs leave a single
// effect at the last contested escort or defence that matches the ending.
function protectedSystem(objective){
  if(objective.type==='defend'||objective.type==='escort')return objective.systemId;
  if(objective.type==='all')return objective.objectives.map(protectedSystem).find(Boolean);
}
export function missionLocalEffect(definition,run,outcome){
  const failed=outcome==='failure';
  if(definition.kind==='contract'){
    const effect=definition.contract?.effect;
    if(!effect||!failed)return effect;
    if(run.history.findLast(row=>row.node===run.node)?.completed?.outcome!=='failure')return;
    if(effect.type==='security')return {...effect,level:-1};
    if(effect.type==='price')return {...effect,multiplier:2-effect.multiplier};
    return;
  }
  if(!['campaign','arc'].includes(definition.kind))return;
  for(let i=run.history.length-1;i>=0;i--){
    const entry=run.history[i],node=definition.nodes[entry.node];
    if(!node||!entry.completed)continue;
    const systemId=protectedSystem(node.objective);
    if(!systemId)continue;
    const hostile=effect=>effect.type==='spawn'&&effect.hostile;
    if(!node.enter?.some(hostile)&&!node.events?.some(event=>event.effects?.some(hostile)))continue;
    if(entry.completed.outcome===outcome)return {type:'security',systemId,level:failed?-1:1};
    return;
  }
}
