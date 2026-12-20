// A retry only recreates the failed step's own spawns. If all reinforcements
// came from earlier steps, even full repairs cannot undo destroyed hulls.
// Keep the normal retry when a spawn, a pending launch or missing legacy
// evidence makes that upper bound uncertain.
function lostFleet(run,node,test){
  if(test?.any)return test.any.some(condition=>lostFleet(run,node,condition));
  const limit=test?.battleBelow,groups=limit && node.battle?.[limit.side];
  if(!groups)return false;
  const restores=effect=>['spawn','launchWing'].includes(effect.type)&&groups.includes(effect.group);
  if(node.enter?.some(restores)||node.events?.some(event=>event.effects?.some(restores)))return false;
  let total=0,surviving=0;
  for(const group of groups){
    const record=run.groups[group];
    if(!record)continue;
    if(record.pendingLaunch?.length)return false;
    for(const id of record.ids){
      const outcome=record.outcomes?.[id];
      if(!Number.isFinite(outcome?.weight)||outcome.weight<=0)return false;
      total+=outcome.weight;
      if(!outcome.destroyed)surviving+=outcome.weight;
    }
  }
  return total>0&&surviving/total<limit.fraction;
}

// Shared by the Journal and the server's retry command.
export function retryStep(run,definition){
  if(run.stage!=='active'||definition.kind==='contract'||definition.nodes?.[run.node]?.noRetry)return null;
  const rows=run.history.filter(event=>event.node);if(rows.length<2||rows.at(-1).node!==run.node)return null;
  const failed=rows.at(-2),node=definition.nodes?.[failed.node];
  if(failed.completed?.outcome!=='failure'||!node||node.onDisabled===run.node)return null;
  return lostFleet(run,node,node.failWhen)?null:{node:failed.node,title:node.title};
}

// Retry clean-up (chapter 4.4 `grid` -> `glassed` -> retry; engine item 6c). retryStep (mission-system.mjs) already removes a failed node's
// spawned groups and forgets their receipts. The staging effects below keep a receipt too, and a kept receipt makes the effect a no-op the next
// time the node is entered: the clock would not restart, the second failure would not glass the planet or flood the comms. So a retry also
// forgets their receipts and drops the rows they wrote, for the failed node AND the aftermath node the run is leaving. Other effects (credits,
// flags, reputation) keep their receipts so a retry never pays or writes twice.
const STAGING=new Set(['chargeBeam','bodyStrike','hailBurst','cripple','scriptedStrike']);

export function clearStagingEffects(run,definition,nodeIds){
  const nodes=[...new Set(nodeIds)].filter(id=>definition.nodes?.[id]);
  for(const id of nodes){
    const node=definition.nodes[id];
    (node.enter??[]).forEach((effect,index)=>{
      if(STAGING.has(effect.type))run.receipts=run.receipts.filter(receipt=>receipt!==run.id+':'+id+':enter:'+index);
    });
    for(const event of node.events??[]){
      if(!event.effects.some(effect=>STAGING.has(effect.type)))continue;
      const prefix=run.id+':'+id+':event:'+event.id;
      run.receipts=run.receipts.filter(receipt=>receipt!==prefix&&!receipt.startsWith(prefix+':'));
    }
  }
  for(const id of nodes)delete run.wardStrain?.[definition.nodes[id].ward?.group];// a retried cover starts unstrained
  for(const field of ['chargeBeams','bodyStrikes','hailBursts','crippleBeams','scriptedStrikes'])if(run[field])run[field]=run[field].filter(row=>!nodes.includes(row.node));
  if(run.hailEvents)run.hailEvents=run.hailEvents.filter(hail=>!hail.id.startsWith(run.id+':burst:'));
}
