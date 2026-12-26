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

// Ships that decide whether a step is lost, but that an earlier step brought in. A retry can't spawn them again (their spawn belongs to that
// earlier step, and they may have moved on since), so the run keeps a copy of them from the moment the step began, and a retry puts it back.
const lossGroups=test=>!test?[]:[...(test.any??test.all??[]).flatMap(lossGroups),test.groupDestroyed,test.groupExited?.group].filter(group=>typeof group==='string');
const nodeEffects=node=>[...node.enter??[],...(node.events??[]).flatMap(event=>event.effects??[])];
export function borrowedGroups(node){
  const own=new Set(nodeEffects(node).filter(effect=>['spawn','launchWing'].includes(effect.type)).map(effect=>effect.group));
  const decisive=[...lossGroups(node.failWhen),...(['escort','disable'].includes(node.objective?.type)?[node.objective.group]:[])];
  return [...new Set(decisive)].filter(group=>group&&!own.has(group));
}
/** Called as a run enters `id`, before the step's effects: keep the ships it borrows, or the copy its failed step made while the run stands at the aftermath. */
export function keepBorrowedShips(run,definition,id,previous,shipsOf){
  const node=definition.nodes[id],groups={};
  if(definition.kind!=='contract')for(const group of borrowedGroups(node)){
    const record=run.groups[group],ships=record?shipsOf(group):[];
    if(ships.length&&ships.every(ship=>!ship.destroyed&&!ship.disabled))groups[group]=structuredClone({record,ships});
  }
  if(Object.keys(groups).length)run.retryShips={node:id,groups};
  else if(run.retryShips?.node!==previous||run.history.findLast(row=>row.node===previous)?.completed?.outcome!=='failure')delete run.retryShips;
}
const lostForGood=(run,node,id)=>lossGroups(node.failWhen).some(group=>borrowedGroups(node).includes(group)&&!run.retryShips?.groups[group]
  &&(ids=>ids?.length&&ids.every(ship=>run.groups[group].outcomes?.[ship]?.destroyed))(run.groups[group]?.ids))&&run.retryShips?.node!==id;
/** Puts the kept ships back as they were, and lets the step's own orders to them (release, transit, retarget) be given again. */
export function restoreBorrowedShips(region,run,definition,id){
  if(run.retryShips?.node!==id)return;
  const kept=run.retryShips.groups,node=definition.nodes[id];
  for(const [group,{record,ships}] of Object.entries(kept)){
    const ids=new Set([...record.ids,...run.groups[group]?.ids??[]]);
    for(const systemId of new Set([record.systemId,run.groups[group]?.systemId])){
      const world=systemId&&region.get(systemId);
      if(world)world.traffic=world.traffic.filter(ship=>!ids.has(ship.id));
    }
    const world=region.get(record.systemId);if(!world)continue;
    world.traffic.push(...structuredClone(ships));run.groups[group]=structuredClone(record);
  }
  (node.enter??[]).forEach((effect,index)=>{
    if([effect.group,...effect.groups??[]].some(group=>kept[group]))run.receipts=run.receipts.filter(receipt=>receipt!==run.id+':'+id+':enter:'+index);
  });
}

// Shared by the Journal and the server's retry command.
export function retryStep(run,definition){
  if(run.stage!=='active'||definition.kind==='contract'||definition.nodes?.[run.node]?.noRetry)return null;
  const rows=run.history.filter(event=>event.node);if(rows.length<2||rows.at(-1).node!==run.node)return null;
  const failed=rows.at(-2),node=definition.nodes?.[failed.node];
  if(failed.completed?.outcome!=='failure'||!node||node.onDisabled===run.node)return null;
  return lostFleet(run,node,node.failWhen)||lostForGood(run,node,failed.node)?null:{node:failed.node,title:node.title};
}

// Retry clean-up (chapter 4.4 `grid` -> `glassed` -> retry; engine item 6c). retryStep (mission-system.mjs) already removes a failed node's
// spawned groups and forgets their receipts. The staging effects below keep a receipt too, and a kept receipt makes the effect a no-op the next
// time the node is entered: the clock would not restart, the second failure would not glass the planet or flood the comms. So a retry also
// forgets their receipts and drops the rows they wrote, for the failed node AND the aftermath node the run is leaving. Other effects (credits,
// flags, reputation) keep their receipts so a retry never pays or writes twice.
// A retry sends the step's attackers at their target again (retarget), with their grace.
const STAGING=new Set(['retarget','chargeBeam','bodyStrike','hailBurst','cripple','scriptedStrike','stationBreakup','runningLights','stationLights']);

// "The step restarts with fresh ships": a ward that an earlier step brought in (or the prize of its `lure`) is not spawned again, so a retry repairs it instead. Without
// this a step that fails on its ward's damage failed again the moment it was retried. A destroyed or disabled ship stays as it is.
export function repairAttackedWards(node,shipsOf){
  const effects=[...node.enter??[],...(node.events??[]).flatMap(event=>event.effects)],own=new Set(effects.filter(effect=>effect.type==='spawn'&&!effect.join).map(effect=>effect.group));
  const attacked=new Set(effects.filter(effect=>effect.attackGroup&&(effect.type==='retarget'||effect.hostile)).map(effect=>effect.attackGroup));
  if(node.lure)attacked.add(node.lure.prize);
  for(const group of attacked)if(!own.has(group))for(const ship of shipsOf(group)){
    if(ship.missionHostile||ship.destroyed||ship.disabled||!(ship.hull>0))continue;
    for(const [field,cap] of [['hull','maxHull'],['armor','maxArmor'],['shield','maxShield']])if(Number.isFinite(ship[cap]))ship[field]=Math.max(ship[field]??0,ship[cap]);
  }
}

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
  for(const field of ['chargeBeams','bodyStrikes','hailBursts','crippleBeams','scriptedStrikes','stationBreakups','runningLights','stationLights'])if(run[field])run[field]=run[field].filter(row=>!nodes.includes(row.node));
  if(run.hailEvents)run.hailEvents=run.hailEvents.filter(hail=>!hail.id.startsWith(run.id+':burst:'));
}
