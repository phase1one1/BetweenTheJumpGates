// How long the players take beside the owner's own runs: node tools/playtest/log-times.mjs <results> <playtest log.jsonl>
// Totals mislead: an old version had other steps, a compact takes another road, and a test host skips the flying. So only the steps
// that both flew are compared, from the owner's saves alone. Reads the log, never writes to it.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {read} from './mission-pages.mjs';
import {missionById} from './mission-start.mjs';

const median=list=>list.toSorted((a,b)=>a-b)[Math.floor(list.length/2)];
/** [{mission,steps,left,player,log,ratio}] for each mission with flown steps in both. `rows`: the log's lines. */
export function compareTimes(runs,rows,least=2){
  const found=[];
  for(const mission of new Set(runs.map(run=>run.mission))){
    const definition=(()=>{try{return missionById(mission);}catch{return null;}})(),own=new Map(),log=new Map();if(!definition)continue;
    for(const run of runs)if(run.mission===mission&&run.status==='success')for(const [i,step] of run.steps.entries()){
      const id=Object.entries(definition.nodes).find(([,node])=>node.title===step.title&&node.objective.type!=='choice')?.[0];
      if(id)(own.get(id)??own.set(id,[]).get(id)).push((run.steps[i+1]?.at??run.seconds)-step.at);
    }
    for(const row of rows)if(row.missionId===mission&&row.outcome==='success')for(const node of row.nodes??[])if(own.has(node.nodeId)&&node.outcome!=='abandoned')(log.get(node.nodeId)??log.set(node.nodeId,[]).get(node.nodeId)).push(node.seconds);
    const steps=[...log].filter(([,list])=>list.length>=least).map(([id])=>id);if(!steps.length)continue;
    const sum=from=>Math.round(steps.reduce((total,id)=>total+median(from.get(id)),0)),player=sum(own),logged=sum(log);
    found.push({mission,steps,left:[...own.keys()].filter(id=>!steps.includes(id)),player,log:logged,ratio:Math.round(player/logged*100)/100});
  }
  return found;
}
if(import.meta.url===pathToFileURL(process.argv[1]??'').href){
  const [,,folder,file]=process.argv,rows=readFileSync(file,'utf8').split('\n').flatMap(line=>{try{return [JSON.parse(line)];}catch{return [];}});
  const found=compareTimes(read(folder).filter(run=>run.player==='fighter'),rows);
  for(const row of found)console.log(`${row.ratio>=.5&&row.ratio<=2?'inside ':'OUTSIDE'} ${row.mission}: ${row.player} s against ${row.log} s (${row.ratio}) over ${row.steps.join(', ')}${row.left.length?'; not in the log: '+row.left.join(', '):''}`);
  console.log(found.filter(row=>row.ratio>=.5&&row.ratio<=2).length+' of '+found.length+' missions within half to double.');
}
