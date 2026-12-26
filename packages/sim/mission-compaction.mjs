import {simNow} from './sim-random.mjs';
// Mission run compaction (code review MIS-2). An ended run that is fully settled and has left nothing in the world is replaced, in place,
// by a small summary holding only what the readers of ended runs need. Everything else (definition snapshot, groups, spawned ids, hail events,
// observation state) is dropped, so saves, mission transactions and ticks stop growing with every broker visit and contract.
//
// What the readers of an ended run need (inventory 2026-12-02):
//   missionSystemView   history (last 20): id, title, stage, epilogue, pullEarned, history entries with a `choice`;
//                       lastCompact: id, definitionId, stage, definitionSnapshot.contact.name, epilogue, members[].id;
//                       claims: rewardV2 slots/frozen claims, members[].consents, definitionSnapshot.rewards.permits, revision, policyVersion.
//   admit / collect     id, stage, policyVersion (the mission engine's stale-cargo check and claim loop).
//   missionOrder        the "no longer available" lookups by run id.
//   Not compacted:      story runs (kind campaign): the campaign replay library reads their full history and snapshot.
// Anything unsettled (an unpaid claim, a pending item or permit, an online-pay v1 member not paid, a ship still in the world, a live hail) waits.

export const COMPACT_GRACE_SECONDS=120;// lets result screens and the playtest log read the run first
export const COMPACT_INTERVAL_SECONDS=30;
export const KEEP_COMPACTED=200;
const COMPACTABLE_KINDS=['contract','compact'];
const copy=value=>structuredClone(value);

export const isCompacted=run=>run?.compacted===true;

function claimsSettled(run){
  const frozen=run.rewardV2?.frozen;
  if(!frozen)return false;
  const permits=run.definitionSnapshot?.rewards?.permits??[];
  for(const claim of Object.values(frozen.claims??{})){
    if(!claim.cashPaid||claim.itemStatus==='pending'||claim.pool==='due')return false;
    if(claim.absent)continue;
    if(claim.worker&&!claim.personalDone)return false;
    if(claim.worker&&run.stage==='success'&&permits.some(permit=>!claim.permitsDone?.includes(permit)))return false;
  }
  return true;
}
function settled(run,now){
  if(run.stage==='active'||isCompacted(run)||!COMPACTABLE_KINDS.includes(run.definitionSnapshot?.kind))return false;
  if(run.finishedAt!==undefined&&now.clock-run.finishedAt<COMPACT_GRACE_SECONDS)return false;
  if(now.ships.has(run.id))return false;
  if((run.hailEvents??[]).some(event=>event.expiresAt>now.wall)||(run.beatEvents??[]).some(event=>event.expiresAt>now.wall))return false;
  if(run.policyVersion===2)return claimsSettled(run);
  return run.members.every(member=>member.paid);
}

export function summarizeRun(run){
  const snapshot=run.definitionSnapshot??{};
  const summary={id:run.id,definitionId:run.definitionId,definitionVersion:run.definitionVersion,title:run.title,stage:run.stage,compacted:true,
    definitionSnapshot:{id:snapshot.id??run.definitionId,version:snapshot.version??run.definitionVersion,kind:snapshot.kind,title:snapshot.title??run.title,
      ...(snapshot.contact?.name&&{contact:{name:snapshot.contact.name}}),rewards:{permits:copy(snapshot.rewards?.permits??[])}},
    members:run.members.map(member=>({id:member.id,name:member.name,paid:member.paid===true,...(member.consents&&{consents:copy(member.consents)})})),
    history:run.history.filter(event=>event.choice).map(copy),groups:{},cargo:{},receipts:[],finishedAt:run.finishedAt};
  if(run.node!==undefined)summary.node=run.node;
  if(run.epilogue)summary.epilogue=run.epilogue;
  if(run.pullEarned)summary.pullEarned=copy(run.pullEarned);
  if(run.policyVersion===2){
    summary.policyVersion=2;summary.revision=run.revision;
    const slots={},claims={};
    for(const [key,slot] of Object.entries(run.rewardV2.slots??{}))slots[key]={item:slot.item?copy(slot.item):null};
    for(const [key,claim] of Object.entries(run.rewardV2.frozen.claims??{})){
      const {workerData,coop,...rest}=copy(claim);// the score table only feeds the result screen the pilot already holds
      claims[key]={...rest,workerData:workerData?{consents:workerData.consents??[]}:null};
    }
    summary.rewardV2={version:2,slots,frozen:{outcome:run.rewardV2.frozen.outcome,choices:copy(run.rewardV2.frozen.choices??[]),claims}};
  }
  return summary;
}

// Compact every ended, settled run and trim the oldest summaries. Idempotent; never throws into the tick. Returns how many runs changed.
export function compactEndedRuns(region,state){
  try{
    const ships=new Set();
    if(state.runs.some(run=>run.stage!=='active'&&!isCompacted(run)&&COMPACTABLE_KINDS.includes(run.definitionSnapshot?.kind)))
      for(const world of region.values())for(const ship of world.traffic??[])if(ship.missionRun)ships.add(ship.missionRun);
    const now={clock:state.clock??0,wall:simNow(region),ships};
    let changed=0;
    state.runs.forEach((run,index)=>{if(settled(run,now)){state.runs[index]=summarizeRun(run);changed++;}});
    // Compact scenes: only each pilot's latest one is read (the venue's closing line). Older summaries go entirely.
    const tracked=new Set(Object.values(state.tracked??{}));
    const newest=new Map();
    for(const run of state.runs)if(run.definitionSnapshot?.kind==='compact')for(const member of run.members)newest.set(member.id,run.id);
    const keepIds=new Set(newest.values());
    let kept=state.runs.filter(run=>isCompacted(run)&&run.definitionSnapshot?.kind!=='compact').length;
    const before=state.runs.length;
    const next=state.runs.filter(run=>{
      if(!isCompacted(run)||tracked.has(run.id))return true;
      if(run.definitionSnapshot?.kind==='compact')return keepIds.has(run.id);
      if(kept>KEEP_COMPACTED){kept--;return false;}
      return true;
    });
    if(next.length!==before)state.runs.splice(0,before,...next);// in place: callers may hold the array
    return changed+(before-next.length);
  }catch(error){return 0;}
}
