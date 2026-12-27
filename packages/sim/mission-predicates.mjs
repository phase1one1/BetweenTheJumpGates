import {testPullPredicate,testCompactPredicate,testPullLeadsPredicate,testCompactBrokenPredicate} from './pull.mjs';
import {wardStrained} from './mission-cripple.mjs';
import {standoffIs} from './mission-standoff.mjs';
import {battleBelow} from './fleet-battle.mjs';
import {gateHidden,lured,lureSpent} from './mission-lure.mjs';
import {counterReached} from './mission-counter.mjs';
import {gridDown} from './mission-defense.mjs';
import {heardOut} from './hail-turns.mjs';
import {testPsiHeatPredicate} from './psi-heat.mjs';
import {testRoadPredicate} from './hidden-road.mjs';
import {testWordPredicate,testWordToldPredicate,testCasePredicate} from './word-state.mjs';
import {testContactPredicate,testRememberPredicate,testAccessPredicate,accessContext} from './consequences.mjs';

function groupExited(run,{group,kind,target,min=1}){
  const record=run.groups?.[group];
  if(!record?.ids?.length||record.pendingLaunch?.length&&kind==='carrier')return false;
  let count=0;
  for(const id of record.ids){
    const row=record.outcomes?.[id];
    if(row?.exit?.kind!==kind||!(row.departed||kind==='gate'&&row.gateCrossed))continue;
    if(target!==undefined&&row.exit.target!==target)continue;
    if(++count>=min)return true;
  }
  return false;
}

export function testMissionPredicate(test,state,run){
  if(test.all)return test.all.every(child=>testMissionPredicate(child,state,run));
  if(test.any)return test.any.some(child=>testMissionPredicate(child,state,run));
  if(test.not)return !testMissionPredicate(test.not,state,run);
  if(test.flag)return state.flags?.[test.flag]===test.equals;
  if(test.eventFired)return Number.isFinite(run?.eventTimes?.[run.node+':'+test.eventFired]);
  if(test.visited)return (run?.history??[]).some(row=>row.node===test.visited);// the run has been through this step
  if(test.hailed)return (run?.hailReceipts??[]).some(id=>id.endsWith(':'+test.hailed))||(run?.receipts??[]).some(id=>id.endsWith(':event:'+test.hailed));// a transmission of this run, by the id of its hail or its event, in whichever step it was said
  if(test.optionalComplete&&test.optionalComplete!==true)return (run?.history??[]).some(row=>row.optional?.id===test.optionalComplete&&row.optional.status==='complete');// by id: an earlier step's optional objective
  if(test.optionalComplete)return run?.optionalProgress?.status==='complete';
  if(test.standing)return (run.standing?.[test.standing.faction]??0)>=test.standing.min;
  if(test.pull)return testPullPredicate(test.pull,run.personal);
  if(test.compact!==undefined)return testCompactPredicate(test.compact,run.personal);
  if(test.commission!==undefined)return (run.personal?.commission??'open')===test.commission;// the pilot's White Star (white-star.mjs rangerCommission)
  if(test.flies!==undefined)return run.personal?.hullId===test.flies;// the ship that pilot is in: read again as each step begins
  if(test.pullLeads!==undefined)return testPullLeadsPredicate(test.pullLeads,run.personal);
  if(test.compactBroken!==undefined)return testCompactBrokenPredicate(test.compactBroken,run.personal);
  for(const kind of ['contactTrust','contactDebt','contactFlag'])if(test[kind])return testContactPredicate(kind,test[kind],run.personal);
  if(test.remembers)return testRememberPredicate(test.remembers,run.personal);
  if(test.word!==undefined)return testWordPredicate(test.word,run.personal);
  if(test.wordTold!==undefined)return testWordToldPredicate(test.wordTold,run.personal);
  if(test.case)return testCasePredicate(test.case,run.personal);// a gossip case, answered or not (word-state.mjs)
  if(test.psiHeat)return testPsiHeatPredicate(test.psiHeat,run.personal);
  if(test.road)return testRoadPredicate(test.road,run.personal);// trust with the hidden road (hidden-road.mjs)
  if(test.access)return testAccessPredicate(test.access,run.personal,accessContext(run.personal,state,test.access.stationId));
  if(test.lured)return lured(run);
  if(test.lureSpent)return lureSpent(run);
  if(test.gateHidden)return gateHidden(run);
  if(test.counter)return counterReached(run,test.counter);
  if(test.battleBelow)return battleBelow(run,test.battleBelow);
  if(test.standoff!==undefined)return standoffIs(run,test.standoff);
  if(test.wardStrained!==undefined)return wardStrained(run,test.wardStrained);
  if(test.groupTargets){
    const record=run.groups[test.groupTargets.group],targets=run.groups[test.groupTargets.attackGroup]?.ids??[];
    return Object.values(record?.outcomes??{}).some(ship=>!ship.disabled&&!ship.destroyed&&targets.includes(ship.npcTarget));
  }
  if(test.completed)return (state.completed??[]).includes(test.completed);
  if(test.resolved)return (state.resolved??[]).includes(test.resolved);// a campaign episode resolved on this account, usable under `not` (5.3's gate)
  if(test.yearAtLeast)return state.year>=test.yearAtLeast;
  if(test.groupDamaged){
    const record=run.groups[test.groupDamaged],outcomes=Object.values(record?.outcomes??{});
    return !!record&&record.ids.length>0&&outcomes.some(ship=>ship.hull+ship.armor+ship.shield<ship.maxHull+ship.maxArmor+ship.maxShield-(ship.scraped??0)-1e-3);
  }
  if(test.groupDisabled||test.groupDestroyed||test.groupDown){
    const record=run.groups[test.groupDisabled??test.groupDestroyed??test.groupDown],outcomes=Object.values(record?.outcomes??{});
    if(!record?.ids.length||record.pendingLaunch?.length||outcomes.length!==record.ids.length)return false;
    if(test.groupDown)return outcomes.every(ship=>!ship.departed&&(ship.destroyed||ship.hull<=0||ship.disabled));
    if(test.groupDestroyed)return outcomes.every(ship=>ship.destroyed||ship.hull<=0);
    return outcomes.every(ship=>!ship.destroyed&&ship.hull>0&&ship.disabled);
  }
  // One ship of an authored group, counted from 1 in the order its spawn lists them: stopped, and not destroyed.
  if(test.shipDisabled){
    const record=run.groups?.[test.shipDisabled.group],ship=record?.outcomes?.[record.ids[test.shipDisabled.ship-1]];
    return !!ship&&ship.disabled===true&&!ship.destroyed&&ship.hull>0;
  }
  // A ship that left along its route (gate departure, `departs` route end, `jumpOut`) is recorded with `departed:true` in its outcome (mission-scenarios.mjs markMissionDeparted).
  if(test.groupExited)return groupExited(run,test.groupExited);
  // An escorted ship that reached the end of its route and can still fly, whether or not a pilot was there to see it.
  if(test.groupArrived)return Object.values(run.groups[test.groupArrived]?.outcomes??{}).some(ship=>ship.arrived&&!ship.destroyed&&!ship.disabled&&ship.hull>0);
  if(test.gridDown)return gridDown(run);
  if(test.heardOut)return heardOut(run,state.clock??0);
  if(test.groupDeparted){
    const group=run.groups[test.groupDeparted];
    return !group?.pendingLaunch?.length&&Object.values(group?.outcomes??{}).some(ship=>ship.departed);
  }
  if(test.cargoDetected)return !!run.cargo[test.cargoDetected]?.detected;
  if(test.cargoLost)return !!run.cargo[test.cargoLost]?.lost;// mission-entities.mjs trackCargo
  return false;
}
