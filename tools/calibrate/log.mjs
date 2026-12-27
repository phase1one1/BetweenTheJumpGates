// The numbered story missions that people flew, from the owner's play log: which flights can be compared with the test pilots, in what ship, and
// which fights belong to them. The log is only read. The rules for leaving a flight out stand here, and were written before any pilot flew.
import {existsSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

export const LEAST=30;     // seconds: a shorter flight was a skip or a test
export const AWAY=300;     // seconds: a step with so long a stretch of nothing new had nobody at the controls; its numbers are left out
export const NEAR=2*3600;  // seconds: how far from the flight a fight may be that tells the ship, when none was fought in it
export const TAGGED='2026-12-12T17:59'; // from here on a fight says which mission it belongs to
const here=fileURLToPath(new URL('../../',import.meta.url)).replace(/[\\/]\.claude[\\/]worktrees[\\/].*$/,'');
export const LOG=process.env.B5_PEOPLE_LOG??join(here,'logs/playtest/captain-v7.jsonl');

export const rowsOf=text=>text.split('\n').flatMap(line=>{try{return line.trim()?[JSON.parse(line)]:[];}catch{return [];}}); // the last line may be half written
export const readLog=(file=LOG)=>existsSync(file)?rowsOf(readFileSync(file,'utf8')):[];
const seconds=time=>Date.parse(time)/1000;
/** Rows an automated check wrote. */
const machine=row=>/socket-review/.test(JSON.stringify([row.save,row.runId,row.missionId]));
export const isStory=row=>!row.kind&&/^ch\d+-/.test(row.missionId??'')&&Array.isArray(row.nodes)&&!machine(row);
export const keyOf=row=>row.time.slice(0,16).replace(/[-:]/g,'').replace('T','-')+'-'+row.missionId;

const longest=(rows,of)=>{const sums=new Map();for(const row of rows)sums.set(of(row),(sums.get(of(row))??0)+row.seconds+1);return [...sums].sort((a,b)=>b[1]-a[1])[0]?.[0]??null;};
/** The fights of a flight and the ship it was flown in. {ship,from:'the flight'|'a fight near it'|null,fights,others}.
 * Two people play on that server at once, so before fights named their mission only those in the flight's own ship count. */
export function fightsOf(row,all){
  const end=seconds(row.time),start=end-row.totalSeconds,combat=all.filter(one=>one.kind==='combat'&&one.ship&&!machine(one));
  // A fight is written ten quiet seconds after its last shot.
  const inside=combat.filter(one=>{const at=seconds(one.time);return at-10>=start-5&&at-one.seconds-10<=end+2&&at<=end+45;});
  const named=row.time>=TAGGED,mine=named?inside.filter(one=>one.mission?.id===row.missionId):inside.filter(one=>!one.mission);
  const ship=longest(mine,one=>one.ship),fights=mine.filter(one=>one.ship===ship);
  if(ship)return {ship,from:'the flight',fights,others:mine.length-fights.length};
  // No fight in it: the ship of the fights around it, if they were all flown in one hull. With two hulls it may have been the other person.
  const near=combat.filter(one=>Math.min(Math.abs(seconds(one.time)-end),Math.abs(seconds(one.time)-start))<=NEAR).sort((a,b)=>Math.abs(seconds(a.time)-end)-Math.abs(seconds(b.time)-end));
  const sure=near.length&&new Set(near.map(one=>one.hull)).size===1;
  return {ship:sure?near[0].ship:null,from:sure?'a fight near it':null,fights:[],others:0};
}
/** Full health of a ship: the most the log ever saw it with. */
export function fullOf(ship,all){
  const seen=all.filter(row=>row.kind==='combat'&&row.ship===ship).flatMap(row=>[row.healthStart,row.healthEnd]).filter(Number.isFinite);
  return seen.length?Math.max(...seen):null;
}
/** Why a flight cannot be used, from the log alone, or null. */
export function reject(row,ship){
  if(!(row.totalSeconds>=LEAST))return `under ${LEAST} s: a skip or a test`;
  if(!['success','failure'].includes(row.outcome))return 'given up';
  if(!ship)return 'nobody knows the ship';
  return null;
}
const NEXT=node=>[node.onSuccess,node.onFailure,node.onDisabled,...(node.branches??[]).map(row=>row.next)].filter(Boolean);
/** The answers on the way from one step to another over at most `left` steps the log does not name (a step of under a second is not in it), or null. */
function leads(definition,from,to,left,talkOnly=false){
  if(from===to)return [];const node=definition.nodes[from];if(!node||left<0||talkOnly&&!node.choices&&node.objective?.type!=='dock')return null;
  for(const choice of node.choices??[]){const rest=leads(definition,choice.next,to,left-1,talkOnly);if(rest)return [choice.label,...rest];}
  if(!talkOnly||!node.choices)for(const next of NEXT(node)){const rest=leads(definition,next,to,left-1,talkOnly);if(rest)return rest;}
  return null;
}
/** Did the log see the flight from its beginning? The first scene is often answered where the job is offered, and a first step
 * at that berth is over at once, both before the log's first look. */
export const fromStart=(nodes,definition)=>leads(definition,definition.start,nodes[0].nodeId,3,true)!==null;
/** The answers that lead along the steps of a flight, as the buttons name them. */
export function answersOf(nodes,definition){
  const ids=nodes.map(node=>node.nodeId),out=leads(definition,definition.start,ids[0],3)??[];
  for(const [i,id] of ids.entries()){
    const node=definition.nodes[id];if(!node)continue;
    // A fork that was answered before the log's next look, after a step that was flown.
    if(!node.choices){out.push(...(ids[i+1]&&leads(definition,id,ids[i+1],4))||[]);continue;}
    // The next step that the log names; a step seen before gets no new line, so later ones are tried too.
    for(const to of [...ids.slice(i+1),'success','failure']){const way=node.choices.map(choice=>({choice,rest:leads(definition,choice.next,to,3)})).find(row=>row.rest);if(way){out.push(way.choice.label,...way.rest);break;}}
  }
  return [...new Set(out)];
}
