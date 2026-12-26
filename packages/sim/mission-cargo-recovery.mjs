import {occupiedHold} from './cargo.mjs';

const key=pilot=>pilot.legalId||pilot.id;
// Resolve from the pinned objective and the actual spawned identity, never from an order.
export function recoveryContext(region,world,target){
  if(!target.missionEntity||!region?.missionGraph)return null;
  const run=region.missionGraph.runs.find(entry=>entry.id===target.missionRun&&entry.stage==='active');
  const node=run?.definitionSnapshot?.nodes?.[run.node];
  const pending=node?.objective?.type==='escort'&&node.onDisabled;
  const item=pending?run.definitionSnapshot.nodes[pending]?.objective:node?.objective;
  const group=run?.groups?.[item?.group];
  if(item?.type!=='recover'||group?.systemId!==world.systemId||group.ids.length!==1||group.ids[0]!==target.id||target.missionGroup!==item.group)return null;
  return {run,item,pending:!!pending};
}
export function recoveryProblem(region,world,target,pilot,context){
  const {run,item}=context;
  if(!pilot||world.pilots.get(pilot.id)!==pilot||!run.members.some(member=>member.id===key(pilot))||region.missionOnline&&!region.missionOnline.has(key(pilot)))return 'Only a pilot on this mission can recover this shipment.';
  if(target.destroyed||target.hull<=0||!target.disabled||target.boardingState==='scuttled')return 'The disabled carrier is no longer viable.';
  if(run.cargo[item.cargo.id]||pilot.account.missionCargo)return 'A mission shipment already occupies this hold.';
  if(pilot.cargoCapacity-occupiedHold(pilot.account)<item.cargo.quantity)return 'Free '+item.cargo.quantity+' hold unit(s) before recovering the shipment.';
  return null;
}
export function commitRecovery(context,target,pilot){
  const {run,item}=context,carrier=key(pilot),generation=pilot.account.shipGeneration??0;
  const lot={...item.cargo,runId:run.id,contraband:false,carrier,generation};
  run.carrier=carrier;run.cargo[lot.id]={...lot};pilot.account.missionCargo={...lot};
  (run.recoveryReceipts??=[]).push({node:run.node,targetId:target.id,carrier,generation,cargo:lot.id});
  target.boardingState='recovered';target.boardingEndsAt=0;delete target.boardingPilotId;delete target.breachChance;
  pilot.account.receipt='Recovered '+lot.name+'. Deliver it to the named berth.';
}
