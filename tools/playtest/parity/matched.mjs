// A person's fights in missions next to the test pilot's in the very same ones: same mission version, step, ship, enemies, allies and station fire,
// because both flew the mission itself. First fly them:  steps.mjs <log> <revision> --seeds 1,2,3   then
//   node tools/playtest/parity/matched.mjs <log> <folder that steps.mjs wrote>… [--missions id,id] [--part fit|held] [--rows]
// Solo and group fights are told apart. The numbers are a hint: only where the pilot's own spread holds the person's value does a rebuilt fight
// reproduce the logged one. One person's fights show whether the pilot is like that person, not like every player.
import {existsSync,readdirSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {randomFrom} from '../session.mjs';
import {partOf,sessionsOf} from './split.mjs';

const read=file=>readFileSync(file,'utf8').split('\n').flatMap(line=>{try{return [JSON.parse(line)];}catch{return [];}});
const sum=(rows,of)=>rows.reduce((all,row)=>all+(of(row)??0),0),middle=list=>{const s=[...list].sort((a,b)=>a-b),n=s.length;return n?(s[(n-1)>>1]+s[n>>1])/2:null;};
/** The fights of one flight at one step, as one: a step often holds several short ones. */
export const MEASURES={
  'fighting, s':rows=>sum(rows,row=>row.seconds),
  'damage dealt a minute':rows=>60*sum(rows,row=>sum(Object.values(row.weapons),gun=>gun.damage))/Math.max(1,sum(rows,row=>row.seconds)),
  'share of the kills':rows=>{const all=sum(rows,row=>sum(row.enemies,enemy=>enemy.killed));return all?Math.min(1,sum(rows,row=>row.kills)/all):null;},
  'damage taken':rows=>sum(rows,row=>row.taken.total),
  // Of what they came with; nothing after a loss, whatever the next ship has.
  'health left':rows=>rows.some(row=>row.died)?0:rows[0].healthStart?Math.min(1,rows.at(-1).healthEnd/rows[0].healthStart):null,
  'shot down':rows=>+rows.some(row=>row.died),
};
/** 'solo', or 'group' when anybody fought beside the pilot; null when a row with an unknown number of other players leaves it open. */
export const company=rows=>rows.some(row=>row.allies?.count>0||row.others?.count>0)?'group':rows.some(row=>row.others===undefined)?null:'solo';
/** The person's rows as flights: a new one after a pause of ten minutes in the same mission, or when the count of attempts moves on. */
export function flightsOf(rows){
  const out=new Map();
  for(const row of rows.toSorted((a,b)=>a.time<b.time?-1:1)){const id=row.mission.id,list=out.get(id)??out.set(id,[]).get(id),last=list.at(-1)?.at(-1);
    if(!last||Date.parse(row.time)-Date.parse(last.time)>600e3||last.mission.version!==row.mission.version||(last.attempt??1)!==(row.attempt??1))list.push([]);list.at(-1).push(row);}
  return [...out.values()].flat();
}
/** [{step,company,values:{measure:{person,pilot:[…]}}}] for every step where the person fought, solo and in a group apart. `pilot`: the combat rows of
 *  each flight. A person who flew it more than once counts with the middle of those flights (`runs`). */
export function match(person,pilot){
  const real=rows=>rows.filter(row=>row.mission&&row.enemies?.length),by=rows=>Map.groupBy(real(rows),row=>row.mission.id+' / '+row.mission.node),flown=flightsOf(real(person)).map(by),own=Map.groupBy(flown.flatMap(flight=>[...flight]),([step])=>step),flights=pilot.map(by);
  return [...own].map(([step,list])=>{const runs=list.map(([,rows])=>rows),rows=runs.flat(),theirs=flights.map(flight=>flight.get(step)).filter(Boolean);
    return {step,company:company(rows),fights:rows.length,runs:runs.length,flights:theirs.length,values:Object.fromEntries(Object.entries(MEASURES).map(([name,of])=>[name,{person:middle(runs.map(of).filter(value=>value!==null)),runs:runs.map(of).filter(value=>value!==null),pilot:theirs.map(of).filter(value=>value!==null)}]))};});
}
/** Over many steps: how often the person's value lies within the pilot's flights, and the middle difference with its uncertainty (5 to 95 %, by drawing steps). */
export function summary(steps,name,random=randomFrom(1)){
  const rows=steps.map(step=>step.values[name]).filter(value=>value.person!==null&&value.pilot.length);if(!rows.length)return null;
  const off=rows.map(value=>middle(value.pilot)-value.person),draws=Array.from({length:2000},()=>middle(off.map(()=>off[Math.floor(random()*off.length)]))).sort((a,b)=>a-b);
  return {steps:rows.length,within:rows.filter(value=>value.person>=Math.min(...value.pilot)&&value.person<=Math.max(...value.pilot)).length,person:middle(rows.map(value=>value.person)),pilot:middle(rows.map(value=>middle(value.pilot))),off:middle(off),low:draws[100],high:draws[1899]};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
  const args=process.argv.slice(2),only=args.includes('--missions')?args[args.indexOf('--missions')+1].split(','):null,part=args.includes('--part')?args[args.indexOf('--part')+1]:null,[log,...folders]=args.filter((arg,i)=>!arg.startsWith('--')&&!['--missions','--part'].includes(args[i-1]));
  const wanted=row=>row.kind==='combat'&&(!only||only.includes(row.mission?.id)),flights=folders.flatMap(folder=>readdirSync(folder).filter(name=>existsSync(`${folder}/${name}/log`)).map(name=>readdirSync(`${folder}/${name}/log`).flatMap(file=>read(`${folder}/${name}/log/${file}`)).filter(wanted)));
  const flown=new Set(flights.flat().map(row=>row.mission?.id+' '+row.mission?.version)),lines=read(log),of=sessionsOf(lines.map(row=>row.time).filter(Boolean));
  const steps=match(lines.filter(wanted).filter(row=>flown.has(row.mission?.id+' '+row.mission?.version)&&(!part||partOf(of.get(row.time),row.time,row.mission.id)===part)),flights);
  const say=value=>value===null||value===undefined?'-':Math.abs(value)>=20?String(Math.round(value)):String(Math.round(value*100)/100);
  if(args.includes('--rows'))for(const step of steps)console.log(`${step.step} (${step.company??'company unknown'}, ${step.fights} fights of the person in ${step.runs} runs, ${step.flights} flights of the pilot)\n`+Object.entries(step.values).map(([name,{person,runs,pilot}])=>`    ${name}: ${say(person)}${runs.length>1?` (${say(Math.min(...runs))} to ${say(Math.max(...runs))})`:''} | ${pilot.map(say).join(' ')||'did not fight here'}`).join('\n'));
  for(const kind of ['solo','group',null]){
    const here=steps.filter(step=>step.company===kind);if(!here.length)continue;console.log(`\n${kind??'alone or not is unknown'}: ${here.length} steps, ${sum(here,step=>step.fights)} fights of the person; the pilot fought in ${here.filter(step=>step.flights).length} of these steps`);
    for(const name of Object.keys(MEASURES)){const row=summary(here,name);if(row)console.log(`  ${name}: person ${say(row.person)}, pilot ${say(row.pilot)}; difference ${say(row.off)} ${row.steps<5?'(too few steps to say how sure)':`(${say(row.low)} to ${say(row.high)})`}; person within the pilot’s flights at ${row.within} of ${row.steps} steps`);}
  }
  console.log('\nA hint, no verdict on difficulty, until the rebuilt fights reproduce the logged ones.');
}
