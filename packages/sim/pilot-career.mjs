// Career counters on the pilot's account (`account.career`), read by the campaign-complete record (campaign-record.mjs):
//   seconds   time in flight            carried   passengers brought to a berth
//   escorted  escort ships that lived   lost      escort ships destroyed in the pilot's care
// `since` is the campaign year in which counting began, so a record of an older save never claims more than it saw.
// They are additive and optional: a save from before them has none, and the record then leaves the line out instead of showing a zero.

const LIMIT=1e9,fields=['seconds','carried','escorted','lost'];
const whole=value=>Number.isFinite(value)&&value>=0?Math.min(LIMIT,value):0;

export function noteCareer(account,field,amount){
  if(!account||!fields.includes(field)||!Number.isFinite(amount)||amount<=0)return;
  const career=account.career??={};
  career[field]=Math.min(LIMIT,whole(career[field])+amount);
}
// Called once for each pilot the first time counting reaches them.
function begin(account,year){
  if(Number.isInteger(year)&&!Number.isInteger(account.career?.since))(account.career??={}).since=year;
}
// Called with each world step for the pilots in it: only time in flight counts.
export function stepCareer(pilots,dt,year){
  for(const pilot of pilots)if(pilot.account&&!pilot.docked&&!pilot.disabled&&!(pilot.trainingRecoverySeconds>0)){begin(pilot.account,year);noteCareer(pilot.account,'seconds',dt);}
}
// The escorted ships of a finished run, once: every group an escort objective named, alive or destroyed.
// `find(region,run,group)` is findMissionEntities, passed in: regional.mjs steps this module, so importing it here would close a cycle.
export function noteRunCareer(region,run,pilots,find){
  if(run.careerNoted||region.trainingReplay)return;
  run.careerNoted=true;
  const nodes=run.definitionSnapshot?.nodes??{},visited=new Set((run.history??[]).map(event=>event.node).filter(Boolean));
  const groups=new Set([...visited].map(id=>nodes[id]?.objective).filter(goal=>goal?.type==='escort').map(goal=>goal.group));
  let escorted=0,lost=0;
  for(const group of groups){
    const total=run.groups?.[group]?.ids?.length??0;
    const down=find(region,run,group).filter(ship=>ship.destroyed||!(ship.hull>0)).length;
    lost+=down;escorted+=Math.max(0,total-down);
  }
  for(const pilot of pilots){if(escorted||lost)begin(pilot.account,region.missionGraph?.year);noteCareer(pilot.account,'escorted',escorted);noteCareer(pilot.account,'lost',lost);}
}
