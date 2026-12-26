import {testMissionPredicate} from './mission-predicates.mjs';

// The routing rule that applies to this failure, if any (mission-objective-progress.mjs failureTarget).
export const failureBranch=(node,state,run,cause)=>node.failureBranches?.find(entry=>(!entry.cause||entry.cause===cause)&&(!entry.when||testMissionPredicate(entry.when,state,run)));

// Resolve while the failed node still owns its groups, before withdrawal and
// cleanup can change a predicate or remove the ship that explains the loss.
function subject(run,group,fallback='The target'){
  const ships=run.groups?.[group]?.config?.ships;
  if(ships?.length!==1||!ships[0].name)return fallback;
  return ships[0].name+(ships[0].count>1?' ×'+ships[0].count:'');
}

function conditionReason(test,state,run){
  if(test.any){
    const matched=test.any.find(child=>testMissionPredicate(child,state,run));
    return matched&&conditionReason(matched,state,run);
  }
  if(test.all)return [...new Set(test.all.map(child=>conditionReason(child,state,run)).filter(Boolean))].join(' ');
  if(test.wardStrained)return subject(run,test.wardStrained.group??test.wardStrained,'The protected ship')+' reached its strain limit.';
  if(test.battleBelow){
    const {side,fraction}=test.battleBelow;
    return (side==='allies'?'Allied':'Enemy')+' fleet strength fell below '+Number((fraction*100).toFixed(6))+'%.';
  }
  if(test.groupDestroyed)return subject(run,test.groupDestroyed,'The protected group')+' was destroyed.';
  if(test.groupDown)return subject(run,test.groupDown,'The protected group')+' was disabled or destroyed.';
  if(test.groupDisabled)return subject(run,test.groupDisabled)+' was disabled.';
  if(test.groupDeparted||test.groupExited)return subject(run,test.groupDeparted??test.groupExited.group)+' departed.';
  if(test.groupDamaged)return subject(run,test.groupDamaged)+' took damage.';
}

function objectiveReason(item,inspect,state,run,timeout){
  if(item.objectives){
    const child=item.objectives.find(part=>timeout?!inspect(part).done:inspect(part).failed);
    return child&&objectiveReason(child,inspect,state,run,timeout);
  }
  const target=subject(run,item.group),record=run.groups?.[item.group];
  if(timeout){
    if(item.until?.groupDestroyed&&run.groups[item.until.groupDestroyed]&&!testMissionPredicate(item.until,state,run))
      return 'Time expired before '+subject(run,item.until.groupDestroyed,'the target')+' was destroyed.';
    if(item.type==='defend'&&inspect(item).needsContribution)return 'Time expired with too little combat contribution.';
    if(item.type==='wait'){
      const pending=(item.until?.all??[item.until]).filter(test=>test?.groupDown&&!testMissionPredicate(test,state,run));
      if(pending.length)return 'Time expired with threats still active · '+pending.map(test=>subject(run,test.groupDown)).join(', ');
    }
    if(item.group)return 'Time expired before you could '+({escort:'escort',disable:'disable',board:'board',scan:'scan',destroy:'destroy',down:'stop'}[item.type]??'secure')+' '+subject(run,item.group,'the target')+'.';
    return;
  }
  if(item.grid)return item.grid.label+' failed.';
  if(item.sameShip)return 'Your ship was lost on the way.';
  if(item.type==='escort')return subject(run,item.group,'The convoy')+' could no longer complete the escort.';
  if(item.type==='deliver'||item.type==='smuggle')return inspect(item).detection??'The shipment was lost.';
  if(item.type==='recover')return 'Could not recover '+item.cargo.name+' from '+subject(run,item.group,'the carrier')+'.';
  if(record?.skipped)return 'The encounter was unavailable.';
  const outcomes=Object.values(record?.outcomes??{});
  if(outcomes.some(ship=>ship.departed||ship.escaped))return target+' got away.';
  if(outcomes.some(ship=>ship.destroyed||ship.hull<=0))return target+' was destroyed.';
  if(item.group)return target+' was lost.';
}

export function failureRecord(node,state,run,cause,inspect){
  if(failureBranch(node,state,run,cause)?.turn)return {outcome:'success'};
  const detail=cause==='condition'?conditionReason(node.failWhen,state,run):objectiveReason(node.objective,inspect,state,run,cause==='timeout');
  const reason=detail||((cause==='timeout'?'Time expired':'Objective failed')+' · '+node.title);
  return {outcome:'failure',cause,reason:reason.slice(0,160)};
}

// Preserve a loss through automatic scenes, ending at a retry or new task.
export function lossPending(run){
  if(run.stage!=='active')return false;
  const history=run.history??[];
  for(let i=history.length-1;i>=0;i--){
    const entry=history[i];
    if(!entry.node)continue;
    const objective=run.definitionSnapshot?.nodes?.[entry.node]?.objective;
    if(entry.completed?.outcome==='failure')return entry.node!==run.node;
    if(!['wait','choice'].includes(objective?.type)||objective.position)return false;
  }
  return false;
}

function previousFailureEntry(run){
  const history=run.history??[];
  if(run.stage==='active'){
    const current=history.findLastIndex(event=>event.node);
    for(let i=current-1;i>=0;i--)if(history[i].node)return history[i];
    return;
  }
  // A debrief or a final wait can separate the loss from settlement. Ignore
  // failures that the crew already retried.
  const retried=new Set();
  for(let i=history.length-1;i>=0;i--){
    const {node,completed}=history[i];
    if(!node||retried.has(node))continue;
    if(completed?.reason)return history[i];
    retried.add(node);
  }
}

export function previousFailure(run){
  return previousFailureEntry(run)?.completed?.reason;
}

// A result can describe the consequence while the retry panel keeps the precise cause.
export function previousFailureImpact(run,definition){
  const entry=previousFailureEntry(run);
  if(entry?.completed?.cause==='timeout')return (run.definitionSnapshot??definition)?.nodes?.[entry.node]?.timeoutImpact;
}

// An individual allied ship can be a loss condition alongside a fleet.
// Never expose an optional, unspawned, hostile or remote contact.
export function protectedHull(node,run,world){
  if(!node.battle||node.ward||!world)return;
  const conditions=node.failWhen?.any??[node.failWhen];
  for(const condition of conditions){
    const id=condition?.groupDestroyed??condition?.groupDown;
    if(!id||!node.battle.allies.includes(id))continue;
    const record=run.groups[id];
    if(record?.systemId!==world.systemId||record.ids.length!==1||record.config?.hostile!==false)continue;
    const ship=world.traffic.find(ship=>ship.id===record.ids[0]&&ship.missionRun===run.id);
    if(ship?.maxHull>0&&ship.hull>0&&!ship.missionDeparted&&!ship.inTransit)
      return {name:ship.name,hull:Math.min(100,Math.ceil(100*ship.hull/ship.maxHull)),
        ...(condition.groupDown&&ship.scriptedHullFloor&&{critical:Math.round(100*ship.scriptedHullFloor)})};
  }
}
