// Mission run basics split out of mission-scenarios.mjs (no behaviour change): who flies a run, where its groups are, pinned-run repairs and the cargo pickup lookup.
import {occupiedHold} from './cargo.mjs';
import {locate} from './regional.mjs';
import {worldsOf} from './hyperspace.mjs';
import {missionPilotKey} from './pilot-key.mjs';
export {missionPilotKey};
export function missionPilots(region,run){
  return worldsOf(region).flatMap(world=>[...world.pilots.values()]).filter(pilot=>run.members.some(member=>member.id===missionPilotKey(pilot))&&(run.policyVersion!==2||!region.missionOnline||region.missionOnline.has(missionPilotKey(pilot))));
}
// A proximity trigger (event or hail) fires near a live ship of its group. A derelict the mission spawned disabled (a wreck to scan or
// board) still marks its place; a ship disabled in the fight does not.
export const proximityAnchor=ship=>!ship.destroyed&&ship.hull>0&&(!ship.disabled||!!ship.missionDerelict);
// Local to a single pass over a stable roster. Entries reference live ships
// so changes to target eligibility remain visible throughout movement.
export function missionTrafficIndex(world){
  const byId=new Map();
  for(const ship of world.traffic)byId.set(ship.id,ship);
  return byId;
}
export function findMissionEntities(region,run,group,contacts){
  const record=run.groups[group];
  if(!record)return [];
  const world=region.get(record.systemId);
  const byId=contacts?.get(world)?.byId;
  return record.ids.map(id=>byId?byId.get(id):world.traffic.find(ship=>ship.id===id)).filter(Boolean);
}
// Copy only explicitly authored staging from a newer catalog definition to the
// matching spawn in an old pinned run. Existing routes and all other story data
// remain pinned. An already-ticked or retargeted ship is never restarted.
export function migratePendingEscortGrace(region,run,current){
  const saved=run.definitionSnapshot;
  if(!saved||!current||current.id!==saved.id||!(current.version>saved.version)||(run.escortGraceCatalogVersion??0)>=current.version)return;
  for(const [nodeId,node] of Object.entries(saved.nodes??{}))for(const spawn of node.enter??[]){
    if(spawn.type!=='spawn'||spawn.escortGraceSeconds!==undefined)continue;
    const newer=current.nodes?.[nodeId]?.enter?.find(item=>item.type==='spawn'&&item.group===spawn.group&&item.attackGroup===spawn.attackGroup&&item.hostile===spawn.hostile&&item.escortGraceSeconds!==undefined);
    if(!newer)continue;
    spawn.escortGraceSeconds=newer.escortGraceSeconds;
    const record=run.groups?.[spawn.group];
    if(!record||record.config?.attackGroup!==spawn.attackGroup)continue;
    for(const ship of findMissionEntities(region,run,spawn.group)){
      if(ship.missionAttackGroup===spawn.attackGroup&&ship.missionCombatMovement===undefined&&ship.missionHealth===undefined&&ship.missionEscortSeen===undefined&&ship.missionHoldFire!==true&&!ship.missionEscortStaging)
        ship.missionEscortStaging={remaining:newer.escortGraceSeconds,arrived:false};
    }
  }
  run.escortGraceCatalogVersion=current.version;
}
function pickupObjectives(item){return item?.objectives?item.objectives.flatMap(pickupObjectives):['dock','deliver','smuggle'].includes(item?.type)?[item]:[];}
const failedLot=(run,id)=>(run.history??[]).some(event=>event.completed?.outcome==='failure'&&pickupObjectives(run.definitionSnapshot?.nodes?.[event.node]?.objective).some(item=>item.cargo===id));
export function cargoPickupLocation(run){
  if(run.pickup)return run.pickup;
  // Old pinned runs predate pickup records. Infer only a proven successful
  // dock edge, never a failed/ambiguous timeout or an arbitrary remote actor.
  const definition=run.definitionSnapshot,history=run.history??[];
  for(let i=history.length-2;i>=0;i--){
    const event=history[i],node=definition?.nodes[event.node],next=history.slice(i+1).find(entry=>entry.node)?.node;
    if(event.completed?.pickup)return event.completed.pickup;
    if(event.completed?.outcome==='failure'||!node||node.onSuccess!==next||node.onFailure===next)continue;
    const objective=pickupObjectives(node.objective)[0];
    if(objective)return {systemId:objective.systemId,portId:objective.portId,actor:run.cargo[objective.cargo]?.carrier,nodeId:event.node,inferred:true};
  }
  const issuer=definition?.contact;
  return issuer&&{systemId:issuer.systemId,portId:issuer.portId,actor:run.members[0]?.id,nodeId:null,inferred:true};
}
// A run's cargo goes ashore: the lot counts as delivered and nobody carries it. Used by a delivery and by the effect `unload`.
export function landCargo(region,run,id){
  for(const pilot of missionPilots(region,run))if(pilot.account.missionCargo?.id===id&&pilot.account.missionCargo.runId===run.id)delete pilot.account.missionCargo;
  if(run.cargo[id])run.cargo[id].delivered=true;
}
const undelivered=(region,run)=>Object.values(run.cargo??{}).filter(lot=>!lot.delivered)
  .map(lot=>({lot,carrier:missionPilots(region,run).find(pilot=>missionPilotKey(pilot)===lot.carrier)})).filter(row=>row.carrier);
const holds=(run,lot,held)=>held?.id===lot.id&&held.runId===run.id;
// Mission cargo goes down with its carrier's ship. Notes that on the lot (the predicate `cargoLost`), once a tick. In a step with `keepsCargo` the
// carrier gets out with it instead, and it is aboard the next ship: he is told so once he has one (`saved`).
export function trackCargo(region,run,node){
  for(const {lot,carrier} of undelivered(region,run)){
    const held=carrier.account.missionCargo,generation=carrier.account.shipGeneration??0;
    if(holds(run,lot,held)&&held.detected)lot.detectedIn??=run.node;
    if(holds(run,lot,held)&&held.saved&&!carrier.trainingRecoverySeconds){
      delete held.saved;carrier.account.lawNotice='You got out of your ship with your mission cargo: '+lot.name+'.';
    }
    if(lot.lost||holds(run,lot,held)&&generation===lot.generation)continue;
    if(node?.keepsCargo&&holds(run,lot,held)){
      held.generation=lot.generation=generation;held.saved=true;
    }else lot.lost=true;
  }
}
// A step that is tried again (`undone`: that step and the one it failed into) starts with the cargo it had: aboard, and not scanned since.
export function restoreCargo(region,run,undone){
  for(const {lot,carrier} of undelivered(region,run)){
    const held=carrier.account.missionCargo;
    if(held&&!holds(run,lot,held))continue;
    lot.generation=carrier.account.shipGeneration??0;lot.registered=!!(held?.registered??lot.registered);
    const note=undone.includes(lot.detectedIn)?undefined:held?.detectionNote;
    if(undone.includes(lot.detectedIn)){lot.detected=false;delete lot.detectedIn;}
    else lot.detected=!!(held?.detected??lot.detected);
    delete lot.lost;
    carrier.account.missionCargo={...lot,...(note&&{detectionNote:note})};
  }
}
// `lift` {systemId, position, radius} on the effect: the lot comes aboard a ship that flies there, instead of at a berth.
export function cargoPickupPilot(region,run,effect,releasedCargo=[]){
  const {lift}=effect,location=lift?{systemId:lift.systemId}:cargoPickupLocation(run),world=region.get(location?.systemId);
  const there=lift?pilot=>!pilot.docked&&pilot.hull>0&&!pilot.destroyed&&Math.hypot(pilot.x-lift.position[0],pilot.y-lift.position[1],pilot.z-lift.position[2])<=lift.radius:pilot=>pilot.docked&&pilot.portId===location.portId;
  const local=missionPilots(region,run).filter(pilot=>locate(region,pilot.id)===world&&there(pilot)&&!pilot.jump&&!pilot.disabled&&!pilot.trainingRecoverySeconds);
  // A lot whose delivery leg already failed (scanned and seized, or lost with its ship) can never be delivered: it frees the hold slot for this run's next pickup.
  const released=pilot=>pilot.account.missionCargo?.runId===run.id&&(releasedCargo.includes(pilot.account.missionCargo.id)||failedLot(run,pilot.account.missionCargo.id));
  const open=local.filter(pilot=>!pilot.account.missionCargo||released(pilot));
  const free=pilot=>Math.max(0,pilot.cargoCapacity-occupiedHold(pilot.account)+(released(pilot)?pilot.account.missionCargo.quantity:0));
  const available=open.filter(pilot=>free(pilot)>=effect.quantity);
  const pilot=available.find(pilot=>missionPilotKey(pilot)===location?.actor)??available[0];
  if(!pilot){
    const berth=world?.sites.find(site=>site.id===location?.portId)?.name??location?.portId??'the proven pickup berth';
    const needed=effect.quantity+' free hold '+(effect.quantity===1?'unit':'units');
    if(lift&&!local.length)throw Object.assign(Error('Fly a joined ship to the marker to take '+effect.name+' aboard; '+needed+' required.'),{pickupAbsent:true});
    if(!local.length)throw Object.assign(Error('Dock a joined pilot at '+berth+' to collect '+effect.name+'; '+needed+' required.'),{pickupAbsent:true});// pickupAbsent: nobody is at the berth (MIS-8 unstick)
    if(!open.length)throw Error('The pilots on this mission at '+berth+' already carry mission shipments. Deliver the current shipment or abandon its operation before collecting '+effect.name+'; '+needed+' required.');
    const label=open.every(p=>free(p)===0)?'Cargo hold full.':'Not enough cargo space.';
    const best=Math.max(0,...open.map(free)),short='Free '+effect.quantity+' hold '+(effect.quantity===1?'unit':'units')+' to take '+effect.name+' (your hold: '+best+' free).';
    throw Object.assign(Error(label+' Collecting '+effect.name+' needs '+needed+'; '+open.map(p=>p.name+' has '+free(p)+' available ('+(occupiedHold(p.account)-(released(p)?p.account.missionCargo.quantity:0))+'/'+p.cargoCapacity+' used)').join(', ')+'. Free space by unloading or jettisoning ordinary cargo from Inventory.'),{blocker:short});
  }
  return pilot;
}
