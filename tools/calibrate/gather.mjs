// Lays a person's flight and the pilots' flights of the same game side by side: {flight,person,pilots,crashed,notes}. Reads the play log and the
// results of fly.mjs, changes neither.
import {existsSync,readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {fightsOf,keyOf,fullOf,rowsOf,isStory} from './log.mjs';
import {ownerNumbers,fromVitals} from './owner-numbers.mjs';

const json=file=>{try{return JSON.parse(readFileSync(file,'utf8'));}catch{return null;}};
/** The numbers of a pilot's flight: from the play log the game wrote about it; when it came to no end (the log writes a mission at its end), from the result.
 * `cut`: a step it was still in when the flight was stopped. */
export function pilotNumbers(run,rows,{definition,ship}){
  const line=rows.findLast(row=>!row.kind&&row.missionId===run.mission),fights=rows.filter(row=>row.kind==='combat'),full=fullOf(ship,fights)??undefined;
  const steps=run.steps.filter(step=>step.node),spans=steps.map((step,i)=>({node:step.node,at:step.at,until:steps[i+1]?.at??run.steps[run.steps.indexOf(step)+1]?.at??run.seconds}));
  let numbers;
  if(line)numbers=ownerNumbers(line,fights,{definition,full,who:'pilot',ship});
  else{
    const nodes=[];for(const span of spans){const seen=nodes.find(row=>row.nodeId===span.node);if(seen)seen.seconds+=span.until-span.at;else nodes.push({nodeId:span.node,seconds:span.until-span.at,deadAirSeconds:null,firstContactSeconds:null});}
    // The log's clock is the flight's own, so the fights are placed as in a person's flight: by when they began.
    numbers=ownerNumbers({missionId:run.mission,version:run.version,outcome:'unfinished',totalSeconds:nodes.reduce((sum,row)=>sum+row.seconds,0),time:fights.at(-1)?.time??'9999',nodes},fights,{definition,full,who:'pilot',ship});
    if(numbers.steps.length)numbers.steps.at(-1).cut=true;
    if(fights.length&&fights.some(row=>!row.mission))for(const step of numbers.steps)step.lost=step.least=step.deaths=null; // nobody can say in which step
  }
  numbers.deaths=Math.max(numbers.deaths??0,run.deaths??0);
  if(run.vitals?.length){const seen=fromVitals(run.vitals,spans);for(const step of numbers.steps){const rows=seen.filter(row=>row.step===step.step&&row.lost!==null);if(rows.length){step.lostAll=rows.reduce((sum,row)=>sum+row.lost,0);step.least=Math.min(...rows.map(row=>row.least));}}}
  // What the pilot did wrong, by its own account, in seconds for each step.
  for(const step of numbers.steps){const own=(run.mistakes??[]).filter(row=>row.step===step.step);step.stuck=own.length?own.reduce((sum,row)=>sum+Math.max(0,row.until-row.at),0):0;step.wrong=own[0]?.what??null;}
  return numbers;
}
/** `flights`: rows of split.json. `definitionOf(flight)`. `folderOf(flight,seed)`. */
export function gather(flights,all,{definitionOf,folderOf,seeds=[1,2,3]}){
  const missions=new Map(all.filter(isStory).map(row=>[keyOf(row),row]));
  return flights.map(flight=>{
    const row=missions.get(flight.key),definition=definitionOf(flight),pilots=[],crashed=[];let missing=0;
    if(!row)throw Error('not in the log: '+flight.key);
    const seen=[];
    for(const seed of seeds){
      const folder=folderOf(flight,seed),run=json(join(folder,'run.json'));if(!run){missing++;continue;}
      if(run.crashed||run.stopped){crashed.push(String(run.crashed??run.stopped).slice(0,200));continue;}
      const log=join(folder,'log'),rows=existsSync(log)?readdirSync(log).flatMap(name=>rowsOf(readFileSync(join(log,name),'utf8'))):[];
      seen.push(...rows);pilots.push({seed,done:run.done,...pilotNumbers(run,rows,{definition,ship:flight.ship})});
    }
    const {fights,from}=fightsOf(row,all),full=fullOf(flight.ship,[...seen,...fights]);
    return {flight,definition,person:ownerNumbers(row,fights,{definition,full,ship:flight.ship}),shipFrom:from,pilots,crashed,missing};
  });
}
