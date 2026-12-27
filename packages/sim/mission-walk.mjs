// The structural pilot: takes a mission from its offer to its end through the real mission system (missionOrder / advanceMissionSystem),
// meeting each objective in turn without flying it. Used by mission-autoplay.test.mjs, and by the playtest harness (tools/playtest/past.mjs)
// to give a pilot the history of the missions before the one it flies. Not a test file and not game code.
import {missionOrder,missionSystemView,advanceMissionSystem} from './mission-system.mjs';
import {offerOf,offerApproaches,sceneOf} from './mission-offers.mjs';
import {venueOf} from './mission-venue.mjs';
import {friendlyFire,immuneTo} from './named-killer.mjs';
import {findMissionEntities,missionPilotKey,wardGateHop} from './mission-scenarios.mjs';
import {boardPirate,advanceBoarding,BOARDING_CHANNEL_MS} from './boarding.mjs';
import {definitions,place,reaches,order,dockAtPickup,satisfyDefense,holdAttention} from './mission-autoplay-support.mjs';
import {openEndPosition} from './cover-pilot.mjs';

/** What the walks of this process used, for the coverage tests. */
export const exercised=new Set();
export const venuePath=new Set(),scenesSeen={landing:0,comms:0};
// The structural runner moves wings but never ticks their weapons. Supply only the
// missing hits for required targets they actually acquire. Leave events, negations
// and alternative branches to the mission system.
function satisfyAlliedFire(region,run,condition){
  for(const child of condition?.all??[])satisfyAlliedFire(region,run,child);
  if(!condition?.groupDown)return;
  for(const target of findMissionEntities(region,run,condition.groupDown)){
    if(!target.missionHostile||target.destroyed||target.disabled||target.missionDeparted||target.scriptedHullFloor)continue;
    const world=region.get(run.groups[condition.groupDown].systemId);
    if(world.traffic.some(ally=>ally.missionRun===target.missionRun&&ally.missionHostile===false&&ally.npcTarget===target.id&&
      !ally.destroyed&&!ally.disabled&&!ally.missionHoldFire&&ally.hull>0&&!immuneTo(target,ally.id)&&!friendlyFire(target,world,ally.id))){
      target.hull=0;target.destroyed=true;
    }
  }
}
function satisfy(region,pilot,run,objective,log){
  exercised.add(objective.type);
  const key=missionPilotKey(pilot);
  switch(objective.type){
    case 'all':for(const child of objective.objectives)satisfy(region,pilot,run,child,log);return;
    case 'any':satisfy(region,pilot,run,objective.objectives[0],log);return;
    case 'travel':place(region,pilot,objective.systemId,{position:objective.position});return;
    case 'defend':satisfyDefense(region,pilot,run,objective);return;
    case 'dock':place(region,pilot,objective.systemId,{portId:objective.portId});return;
    case 'deliver':case 'smuggle':{
      const lot=run.cargo[objective.cargo];
      if(lot&&lot.carrier===key)place(region,pilot,objective.systemId,objective.portId?{portId:objective.portId}:{position:openEndPosition(region,run,objective,pilot)});
      return;
    }
    case 'supply':{
      const account=pilot.account;
      if(objective.commodityId==='ore')account.ore=Math.max(account.ore??0,objective.quantity);
      else if(objective.commodityId==='pressure-seals')account.crates=Math.max(account.crates??0,objective.quantity);
      else(account.commodityCargo??={})[objective.commodityId]=Math.max(account.commodityCargo[objective.commodityId]??0,objective.quantity);
      place(region,pilot,objective.systemId,{portId:objective.portId});return;
    }
    case 'recover':{
      const ship=findMissionEntities(region,run,objective.group)[0],systemId=run.groups[objective.group].systemId;
      if(ship){place(region,pilot,systemId,{position:[ship.x,ship.y,ship.z]});const world=region.get(systemId);boardPirate(world,pilot,{action:'plunder',targetId:ship.id,attempt:(ship.boardingAttempts??0)+1},0);advanceBoarding(world,undefined,BOARDING_CHANNEL_MS);}
      return;
    }
    case 'destroy':case 'disable':case 'down':case 'board':
      for(const ship of findMissionEntities(region,run,objective.group)){
        // 'down' accepts destroyed or disabled ships (mission-system.mjs); the shortcut destroys them.
        if(objective.type==='destroy'||objective.type==='down'){ship.hull=0;ship.destroyed=true;}
        else{ship.disabled=true;ship.boardingState='disabled';ship.hull=Math.max(1,ship.hull*.1);if(objective.type==='board')ship.plundered=true;}
      }
      return;
    case 'escort':{
      const ships=findMissionEntities(region,run,objective.group).filter(s=>!s.destroyed&&s.hull>0);
      const ship=ships[0];
      if(ship)place(region,pilot,run.groups[objective.group].systemId,{position:[ship.x+60,ship.y,ship.z]});
      // A gate hop ends when the ward has gone through with the pilot's jump (owner 2026-11-29); this shortcut marks it through (the real jump is flown in ward-gate-crossing.test.mjs).
      if(wardGateHop(run.definitionSnapshot,run.node,objective))for(const s of ships)s.missionGateDone=true;
      return;
    }
    case 'scan':{
      const ship=objective.group&&findMissionEntities(region,run,objective.group)[0];
      const at=objective.position??(ship&&[ship.x,ship.y,ship.z]);
      if(at){place(region,pilot,objective.systemId,{position:at});
        if(!run.interacting)order(region,pilot,{action:'interact'},run);}
      return;
    }
    case 'wait':
      if(run.definitionSnapshot.nodes[run.node].lure){holdAttention(region,pilot,run,run.definitionSnapshot.nodes[run.node].lure);return;}
      if(objective.position)place(region,pilot,objective.systemId,{position:objective.position});
      satisfyAlliedFire(region,run,objective.until);return;
    case 'choice':return;
    default:throw Error('autoplay does not know objective type '+objective.type);
  }
}
function choose(region,pilot,runOf,pick){
  const definition=runOf().definitionSnapshot,node=definition.nodes[runOf().node];
  const reach=node.choices.filter(c=>reaches(definition,c.next)),candidates=reach.length?reach:node.choices;
  const wanted=pick?.(definition,runOf().node,node.choices);
  for(const choice of wanted?[wanted,...candidates]:candidates){
    for(let attempt=0;attempt<2;attempt++){
      if(order(region,pilot,{action:'choose',choiceId:choice.id},runOf()))return choice;
      if(attempt===0)dockAtPickup(region,pilot,runOf());// a cargo choice needs the carrier at the pickup berth
    }
  }
  return null;
}
/**
 * Walks one mission from its offer to its end. The graph and its runs are replaced when a transaction rolls back, so they are always re-read
 * from the region. The pilot must be able to take the offer. `pick(definition,node,choices)` names the answer to give; without it, or when the
 * game refuses it, the first answer that can still reach success. `onStep(active,run)` is shown each step as the pilot's client would be.
 * `lose(node)`: true for a step to lose where it can be lost: its wards are destroyed and its clock runs out.
 */
export function walkMission(region,pilot,definition,{stopAtFirstAction=false,forceRecovery=false,pick,onStep,lose}={}){
  const log=[],graph=()=>region.missionGraph,run=()=>graph().runs.at(-1);
  // A flight that stands apart is under way from the moment the Journal opens it (prepareApartFlight).
  const begun=!!definition.apart&&run()?.definitionId===definition.id&&run().stage==='active';
  // E4: the mission is accepted through the venue path. The pilot walks into the offer's venue, the offer must be there with its
  // resident (named in the venue's roster and in the projection), and only then is the accept order sent from that row.
  const offer=offerOf(definition);
  place(region,pilot,offer.systemId,{portId:offer.portId});
  const view=missionSystemView(region,pilot,definitions);
  // Plan 4b: a generated contract is accepted at its port's Contracts terminal; the favour (and every story mission) through the venue.
  if(definition.contract&&!definition.contract.favour){
    const posted=view.contracts.find(entry=>entry.id===definition.id);
    if(!posted?.here||!posted.eligible)return {region,pilot,log,graph,run,error:'contract not on its terminal: '+JSON.stringify(posted&&{here:posted.here,eligible:posted.eligible,blocked:posted.blockedReason})};
    if(view.offers.some(entry=>entry.id===definition.id)||view.contracts.some(entry=>!entry.contract||entry.contact.portId!==offer.portId))return {region,pilot,log,graph,run,error:'terminal lists a story mission or another port\'s contract'};
  }
  const row=definition.contract&&!definition.contract.favour?view.contracts.find(entry=>entry.id===definition.id):view.offers.find(entry=>entry.id===definition.id);
  const venue=venueOf(offer.portId),residents=view.residents??[];
  // A flight that stands apart starts from the Journal, so no venue may list it.
  if(definition.apart&&row)return {region,pilot,log,graph,run,error:'an apart flight is listed in a venue'};
  if(definition.apart||definition.contract&&!definition.contract.favour){venuePath.add(definition.id);}
  else if(!row?.here||!offerApproaches.includes(row.approach)||!row.resident||!residents.includes(row.resident)||!venue?.contacts.some(entry=>entry.name===row.resident))
    return {region,pilot,log,graph,run,error:'offer not reachable from its venue: '+JSON.stringify(row&&{here:row.here,approach:row.approach,resident:row.resident})};
  venuePath.add(definition.id);
  const accepted=begun||missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:row?.offerRevision??graph().worldRevision},definitions);
  if(!accepted)return {region,pilot,log,graph,run,error:'accept refused: '+graph().notice};
  for(let step=0;step<6000;step++){
    if(run().stage!=='active')break;
    const node=run().definitionSnapshot.nodes[run().node];
    log.push(run().node);
    if(onStep&&log.at(-2)!==log.at(-1))onStep(missionSystemView(region,pilot,definitions).active,run());
    if(node.objective.type==='choice'){
      // E6: a landing scene is open at its berth when the pilot arrives there (a node with no `at` inherits the berth the pilot
      // just docked at, so the pilot must already be there); a comms scene is a hail in flight.
      const scene=sceneOf(run().definitionSnapshot,run().node),shown=missionSystemView(region,pilot,definitions).active?.scene;
      if(scene?.kind==='landing'){
        if(!shown?.here){
          if(!node.at&&!scene.debrief)return {region,pilot,log,graph,run,error:'scene at '+run().node+' did not open on arrival: '+JSON.stringify(shown)};
          place(region,pilot,scene.systemId,{portId:scene.portId});
          if(!missionSystemView(region,pilot,definitions).active?.scene?.here)return {region,pilot,log,graph,run,error:'scene at '+run().node+' did not open when docking at its berth'};
        }
        scenesSeen.landing++;
      }else if(scene?.kind==='comms'){
        if(shown?.kind!=='comms')return {region,pilot,log,graph,run,error:'comms scene at '+run().node+' is not projected: '+JSON.stringify(shown)};
        scenesSeen.comms++;
      }
      if(node.departureChoice&&!order(region,pilot,{action:'requestDeparture'},run()))return {region,pilot,log,graph,run,error:'departure request refused at '+run().node+': '+graph().notice};
      if(!choose(region,pilot,run,pick))return {region,pilot,log,graph,run,error:'no choice could be taken at '+run().node+': '+graph().notice};
      continue;
    }
    if(stopAtFirstAction)return {region,pilot,log,graph,run,stopped:true};
    if(node.enterOnArrival&&run().clockStart===undefined&&node.objective.type!=='dock'){
      const gate=region.get(node.enterOnArrival).gate;
      place(region,pilot,node.enterOnArrival,{position:[gate.x,gate.y,gate.z]});
      advanceMissionSystem(region,.05,definitions);
    }
    if(node.onFailure&&lose?.(node)){
      const lost=run().node;
      for(const group of Object.keys(run().groups))for(const ship of findMissionEntities(region,run(),group))if(ship.missionRole==='protect'&&!ship.scriptedHullFloor){ship.hull=0;ship.destroyed=true;}
      for(let second=0;second<(node.timeout??5)+5&&run().stage==='active'&&run().node===lost;second++)advanceMissionSystem(region,1,definitions);
      if(run().stage!=='active'||run().node!==lost)continue;
    }
    if(forceRecovery&&run().node==='coverSorel')for(const ship of findMissionEntities(region,run(),'sorel-courier')){ship.hull=1;ship.disabled=true;ship.boardingState='disabled';}
    else satisfy(region,pilot,run(),node.objective,log);
    advanceMissionSystem(region,node.objective.type==='wait'||node.objective.type==='scan'?1:.5,definitions);
  }
  const last=run();
  return {region,pilot,log,graph,run,error:last.stage==='active'?'still active after 6000 steps at '+last.node+' ('+last.definitionSnapshot.nodes[last.node].objective.type+'): '+graph().notice:undefined};
}
