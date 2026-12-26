// A shown count: the node field `counter:{id,label,total,from?,...}` puts "Label: 41 of 100" in the flight checklist. What moves it:
//   `to` with `seconds`     it climbs (or falls) from `from` to `to` over that many seconds, only while the predicate `while` holds;
//   `departures:{group,each}` every ship of the group that has left adds `each` (`groups` for several groups); the line also says how many were lost;
//   the effect `{type:'count',id,amount}` adds or takes away.
// The value belongs to the run (`run.counters[id]`), so a later step with the same id goes on from where it stood, and any step may test
// `{counter:{id,atLeast}}`. A later step that counts the same groups also counts a ship that left between the two. A step with `from` starts from it, also when it is tried again; a step without that counts only by effects goes back to the value it began with, while ships that have left stay counted. Values are finite, 0 to `total`, 8 ids a run.
export const MAX_COUNTERS=8,MAX_TOTAL=100000;
const readable=(value,max)=>typeof value==='string'&&value.length>0&&value.length<=max&&value===value.trim()&&!/\p{Cc}/u.test(value);
const within=(value,low,high)=>Number.isFinite(value)&&value>=low&&value<=high;

/** Problem text for a node's `counter` field, or null. `groups` is the set of spawned group names; `predicate` throws on a bad test. */
export function counterProblem(counter,groups,predicate){
  if(!counter||typeof counter!=='object'||Array.isArray(counter))return 'counter must be an object';
  for(const key of Object.keys(counter))if(!['id','label','total','from','to','seconds','while','departures'].includes(key))return 'unknown counter field '+key;
  if(!readable(counter.id,64)||!readable(counter.label,48))return 'counter needs an id and a label of up to 48 characters';
  if(!Number.isInteger(counter.total)||!within(counter.total,1,MAX_TOTAL))return 'counter total must be a whole number from 1 to '+MAX_TOTAL;
  if(counter.from!==undefined&&!within(counter.from,0,counter.total))return 'counter from must be 0 to its total';
  if((counter.to===undefined)!==(counter.seconds===undefined)||counter.to!==undefined&&(counter.from===undefined||!within(counter.to,0,counter.total)||!within(counter.seconds,1,1800)))return 'a timed counter needs from, to and seconds (1 to 1800)';
  if(counter.while!==undefined){if(counter.to===undefined)return 'counter while needs a timed counter';predicate(counter.while);}
  if(counter.departures!==undefined){
    const {group,groups:several,each,...rest}=counter.departures??{},named=several??[group];
    if(Object.keys(rest).length||several!==undefined&&(group!==undefined||!Array.isArray(several))||!named.length||named.length>12||new Set(named).size!==named.length||named.some(name=>!groups.has(name))||!within(each,-MAX_TOTAL,MAX_TOTAL)||each===0||counter.to!==undefined)return 'counter departures needs spawned groups and each, on an untimed counter';
  }
  return null;
}
export const counterEffectProblem=effect=>!readable(effect.id,64)||!within(effect.amount,-MAX_TOTAL,MAX_TOTAL)||effect.amount===0?'count needs a counter id and an amount':null;
export function counterPredicateProblem(test){
  if(!test||typeof test!=='object'||Object.keys(test).some(key=>!['id','atLeast'].includes(key))||!readable(test.id,64)||!within(test.atLeast,0,MAX_TOTAL))return 'counter predicate needs id and atLeast';
  return null;
}
export const counterSpec=run=>run?.definitionSnapshot?.nodes?.[run.node]?.counter??null;
const clamp=(value,total)=>Math.max(0,Math.min(total,Number.isFinite(value)?value:0));
export const departureGroups=({group,groups})=>groups??[group];
// Ships of a departures count that will never leave: destroyed on the way.
const lost=(run,departures)=>departureGroups(departures).flatMap(group=>Object.values(run.groups?.[group]?.outcomes??{})).filter(ship=>!ship.departed&&(ship.destroyed||ship.hull<=0)).length;
const left=(run,departures)=>departureGroups(departures).flatMap(group=>Object.values(run.groups?.[group]?.outcomes??{})).filter(ship=>ship.departed).length;
// The visit tells a second try of a step from the first: the history grows by one row at every step.
function open(run,spec){
  const rows=run.counters??={},row=rows[spec.id],visit=run.history?.length??0;
  if(row?.visit===visit)return row;
  if(!row&&Object.keys(rows).length>=MAX_COUNTERS)delete rows[Object.keys(rows)[0]];
  // Tried again, a step that counts by effects goes on from the value it first began with. Ships that have left are through for good.
  const again=spec.from===undefined&&!spec.departures&&row?.node===run.node&&Number.isFinite(row.start);
  const of=spec.departures&&departureGroups(spec.departures).join(),goesOn=spec.from===undefined&&of!==undefined&&row?.of===of;
  const value=clamp(spec.from??(again?row.start:row?.value)??0,spec.total);
  return rows[spec.id]={value,start:value,node:run.node,total:spec.total,visit,...(spec.departures&&{gone:goesOn?row.gone:left(run,spec.departures),of})};
}
/** One tick. `holds` tests a predicate for this run. */
export function stepCounter(run,dt,holds){
  const spec=counterSpec(run);
  if(!spec||run.stage!=='active')return;
  const row=open(run,spec);
  if(spec.to!==undefined&&row.value!==spec.to&&(!spec.while||holds(spec.while))){
    const next=row.value+(spec.to-spec.from)/spec.seconds*dt;
    row.value=clamp(spec.to>spec.from?Math.min(spec.to,next):Math.max(spec.to,next),spec.total);
  }
  if(spec.departures){
    const gone=left(run,spec.departures);
    if(gone>row.gone){row.value=clamp(row.value+(gone-row.gone)*spec.departures.each,spec.total);row.gone=gone;}
  }
}
export function applyCount(run,{id,amount}){
  const spec=counterSpec(run),row=spec?.id===id?open(run,spec):run.counters?.[id];
  if(row)row.value=clamp(row.value+amount,row.total);
}
export const counterReached=(run,{id,atLeast})=>(run?.counters?.[id]?.value??0)>=atLeast;
/** What the pilot reads: whole numbers, or null when the step shows no count. */
export function counterView(run){
  const spec=counterSpec(run),row=spec&&run.counters?.[spec.id];
  if(!spec)return null;
  const value=Math.floor(clamp(row?.value??spec.from??0,spec.total)+1e-6);
  const gone=spec.departures?.each>0?lost(run,spec.departures):0;
  return {id:spec.id,label:spec.label,value,total:spec.total,...(gone&&{lost:gone}),text:spec.label+': '+value+' of '+spec.total+(gone?' · '+gone+' lost':'')};
}
