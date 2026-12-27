// The numbers of a person's flight in the shape that all parts of the harness share (docs/plans/harness-loop-20261226.md). The game writes the same
// lines about a test pilot when B5_ROOM_LOG is set, so this reads a pilot's flight as well, and both sides are measured by the same instrument.
// What the log does not hold is null, never 0: `waits` and `stuck` always, `least` for fights before 12 December.
const round=(value,places=2)=>value===null||!Number.isFinite(value)?null:Math.round(value*10**places)/10**places;
const kindOf=objective=>objective?.type??null;

/** `missionRow`: the log's line of a mission. `combatRows`: its fights, all in one ship. Options:
 *  definition (of the version flown): titles, kinds and time limits. full: full health of the ship; without it the most these rows show.
 *  who, ship. Adds to the shared shape: `quiet` (the longest stretch without news, contact or progress) and `contact` of a step. */
export function ownerNumbers(missionRow,combatRows=[],{definition=null,full=null,who='person',ship=combatRows[0]?.ship??null}={}){
  const seen=combatRows.flatMap(row=>[row.healthStart,row.healthEnd]).filter(Number.isFinite),health=full??(seen.length?Math.max(...seen):null);
  const placed=place(missionRow,combatRows);
  const lostIn=rows=>rows.length&&!(health>0)?null:rows.reduce((sum,row)=>sum+(row.taken?.total??0),0)/(health||1);
  const leastIn=rows=>rows.some(row=>row.died)?0:rows.length&&rows.every(row=>Number.isFinite(row.healthMin))?Math.min(...rows.map(row=>row.healthMin)):null;
  const wardIn=rows=>{const wards=rows.map(row=>row.ward).filter(Boolean);return wards.length?wards.some(ward=>ward.lost)?0:Math.min(1,...wards.filter(ward=>ward.healthStart>0).map(ward=>ward.healthEnd/ward.healthStart)):null;};
  // Without any fight on record nobody knows whether there was none or the log did not write them yet.
  const known=combatRows.length>0||missionRow.time>='2026-11-28T21:04';
  const steps=missionRow.nodes.map(node=>{
    const row=definition?.nodes[node.nodeId],rows=placed.get(node.nodeId)??[],limit=row?.timeout;
    return {step:node.nodeId,title:row?.title??null,kind:kindOf(row?.objective),seconds:round(node.seconds,1),lost:known?round(lostIn(rows)):null,least:round(leastIn(rows)),deaths:known?rows.filter(one=>one.died).length:null,
      ward:round(wardIn(rows)),clock:limit?round(Math.max(0,1-node.seconds/limit)):null,waits:null,stuck:null,quiet:round(node.deadAirSeconds??null,1),contact:round(node.firstContactSeconds??null,1)};
  });
  return {mission:missionRow.missionId,version:missionRow.version,who,ship,status:missionRow.outcome,seconds:round(missionRow.totalSeconds,1),deaths:known?combatRows.filter(row=>row.died).length:null,
    lost:known?round(lostIn(combatRows)):null,least:round(leastIn(combatRows)),usable:true,why:null,steps};
}
/** Which step each fight began in: the log says so from 12 December on; before that by the time of day. Map of step to fights. */
export function place(missionRow,combatRows){
  const of=new Map(),put=(id,row)=>of.set(id,[...(of.get(id)??[]),row]),names=new Set(missionRow.nodes.map(node=>node.nodeId)),end=Date.parse(missionRow.time)/1000;
  for(const row of combatRows){
    if(row.mission?.node&&names.has(row.mission.node)){put(row.mission.node,row);continue;}
    const began=Date.parse(row.time)/1000-10-row.seconds;let from=end-missionRow.totalSeconds,found=missionRow.nodes.at(-1)?.nodeId;
    for(const node of missionRow.nodes){if(began<from+node.seconds){found=node.nodeId;break;}from+=node.seconds;}
    if(found)put(found,row);
  }
  return of;
}
/** Health from `run.vitals` ([{at,health,ward}], one a second) where a result has it: the shares lost and the lowest, step by step. The fights
 * above miss what is lost between fights. `steps`: [{node,at,until}]. */
export function fromVitals(vitals,steps){
  return steps.map(({node,at,until})=>{
    const rows=vitals.filter(row=>row.at>=at&&row.at<until&&Number.isFinite(row.health)),wards=vitals.filter(row=>row.at>=at&&row.at<until&&Number.isFinite(row.ward));
    let lost=0;for(let i=1;i<rows.length;i++)lost+=Math.max(0,rows[i-1].health-rows[i].health);
    return {step:node,lost:rows.length?round(lost):null,least:rows.length?round(Math.min(...rows.map(row=>row.health))):null,ward:wards.length?round(Math.min(...wards.map(row=>row.ward))):null};
  });
}
