// How near the test pilots' numbers come to a person's. Pure: no files, no game. The rules below were fixed before any pilot flew.
// A person's value is a hit when it lies in the pilots' range: the least to the most of the seeds, made WIDER times wider at both ends, and a
// little more (`slack`) so that 2 s against 4 s is no miss. The same is asked of two guesses that know nothing of the flight: the median of all
// steps of the other missions, and that median among steps of the same kind (talk or flown). A guess gets a range as wide as the pilots' own.
import {median} from '../playtest/shared.mjs';
import {AWAY} from './log.mjs';

export const WIDER=1.5;
export const MEASURES={seconds:{name:'Seconds in a step',slack:5},quiet:{name:'Longest wait in a step (s)',slack:5},lost:{name:'Health lost in a step (share of full)',slack:.1}};
export const isTalk=kind=>kind==='choice'||kind===null;
export const rangeOf=(values,slack)=>{const min=Math.min(...values),max=Math.max(...values);return {low:Math.max(0,min/WIDER-slack),high:max*WIDER+slack,spread:Math.sqrt((max+slack)/(min+slack))};};
/** The range of a guess: as many times wide as the pilots' range for that step. */
export const guessRange=(guess,spread,slack)=>({low:Math.max(0,guess/(WIDER*spread)-slack),high:guess*WIDER*spread+slack});
const inside=(value,{low,high})=>value>=low&&value<=high;
/** How many times apart two values are; the slack keeps small ones from counting for much. */
export const apart=(a,b,slack)=>Math.exp(Math.abs(Math.log((a+slack)/(b+slack))));

function ranks(list){const order=list.map((value,i)=>[value,i]).sort((a,b)=>a[0]-b[0]),out=[];for(let i=0;i<order.length;){let j=i;while(j<order.length&&order[j][0]===order[i][0])j++;for(let k=i;k<j;k++)out[order[k][1]]=(i+j-1)/2;i=j;}return out;}
/** Spearman's rank correlation, or null for fewer than 5 pairs or when one side never changes. */
export function rankCorrelation(pairs){
  if(pairs.length<5)return null;
  const [x,y]=[0,1].map(side=>ranks(pairs.map(pair=>pair[side]))),mean=(pairs.length-1)/2;let xy=0,xx=0,yy=0;
  for(let i=0;i<x.length;i++){xy+=(x[i]-mean)*(y[i]-mean);xx+=(x[i]-mean)**2;yy+=(y[i]-mean)**2;}
  return xx&&yy?xy/Math.sqrt(xx*yy):null;
}
/** The steps of a flight that say something: [{...person's step, pilots:[steps], left:null|why}]. `flight.begins`: the log began in that step. */
export function stepsOf({flight,person,pilots}){
  return person.steps.map(step=>({flight,mission:flight.mission,...step,talk:isTalk(step.kind),pilots:pilots.flatMap(run=>run.steps.filter(row=>row.step===step.step&&!row.cut)),
    left:step.quiet>=AWAY?'away':flight.begins===step.step?'begun before the log':null}));
}
/** One measure over the steps. `pool`: the steps the guesses are made of (all usable flights). */
export function scoreSteps(steps,key,pool=steps){
  const {slack}=MEASURES[key],known=steps.filter(row=>!row.left&&Number.isFinite(row[key])),rows=[];
  const guessFor=(row,same)=>median(pool.filter(other=>!other.left&&other.mission!==row.mission&&(!same||other.talk===row.talk)).map(other=>other[key]));
  for(const row of known){
    const values=row.pilots.map(pilot=>pilot[key]).filter(Number.isFinite);if(!values.length)continue;
    const range=rangeOf(values,slack),guess=guessFor(row,false),kin=guessFor(row,true),middle=median(values),value=row[key];
    rows.push({mission:row.mission,flight:row.flight,step:row.step,title:row.title,kind:row.kind,talk:row.talk,value,quietOf:row.quiet,pilots:values,middle,hit:inside(value,range),guess,guessHit:guess!==null&&inside(value,guessRange(guess,range.spread,slack)),
      kin,kinHit:kin!==null&&inside(value,guessRange(kin,range.spread,slack)),off:apart(value,middle,slack),guessOff:guess===null?null:apart(value,guess,slack),kinOff:kin===null?null:apart(value,kin,slack)});
  }
  return {key,known:known.length,rows,...sumUp(rows)};
}
export function sumUp(rows){
  const share=of=>rows.length?rows.filter(of).length/rows.length:null;
  return {n:rows.length,missions:new Set(rows.map(row=>row.mission)).size,hit:share(row=>row.hit),guessHit:share(row=>row.guessHit),kinHit:share(row=>row.kinHit),
    off:median(rows.map(row=>row.off)),guessOff:median(rows.map(row=>row.guessOff)),kinOff:median(rows.map(row=>row.kinOff)),rank:rankCorrelation(rows.map(row=>[row.value,row.middle]))};
}
/** The middle 90 of 100 values of `of(rows)` when whole missions are drawn again with replacement: steps of one mission are not independent. */
export function spread(rows,of,times=1000,seed=1){
  const groups=[...Map.groupBy(rows,row=>row.mission).values()];if(groups.length<4)return null;
  let state=seed;const next=()=>{state=(state*48271)%2147483647;return state/2147483647;},found=[];
  for(let i=0;i<times;i++){const value=of(groups.map(()=>groups[Math.floor(next()*groups.length)]).flat());if(Number.isFinite(value))found.push(value);}
  found.sort((a,b)=>a-b);return found.length<times/2?null:[found[Math.floor(found.length*.05)],found[Math.floor(found.length*.95)]];
}
/** Did the pilots take another story branch: to the end, without one step in common with the person? Then nothing about the two can be compared. */
export const otherRoad=({person,pilots})=>pilots.length>0&&pilots.every(run=>run.status!=='unfinished'&&!run.steps.some(step=>person.steps.some(row=>row.step===step.step)));
/** What sets the length of a flown step: the game's own clock, a ride whose length is mostly given, or what the pilot does. */
export const paceSetBy=row=>row.kind==='wait'?'clock':row.kind==='travel'?'ride':'pilot';
/** Whole flights: [{flight,person,pilots}] to {deaths,outcome,seconds}. A flight the log saw only in part, or with nobody at the controls for a while, has no length. */
export function scoreFlights(flights,pool=flights){
  const others=(mission,of)=>pool.filter(row=>row.flight.mission!==mission).map(of);
  const most=list=>[...Map.groupBy(list,value=>value)].sort((a,b)=>b[1].length-a[1].length)[0]?.[0]??null;
  const deaths=[],outcome=[],seconds=[],lost=[];
  for(const {flight,person,pilots} of flights){
    const ended=pilots.filter(run=>['success','failure'].includes(run.status)),row={mission:flight.mission,flight};
    if(pilots.length)outcome.push({...row,value:person.status,pilots:pilots.map(run=>run.status),share:pilots.filter(run=>run.status===person.status).length/pilots.length,hit:pilots.filter(run=>run.status===person.status).length*2>pilots.length,guessHit:most(others(flight.mission,one=>one.person.status))===person.status});
    if(flight.begins)continue;
    if(Number.isFinite(person.deaths)&&ended.length){const values=ended.map(run=>run.deaths),guess=median(others(flight.mission,one=>one.person.deaths));deaths.push({...row,value:person.deaths,pilots:values,hit:person.deaths>=Math.min(...values)&&person.deaths<=Math.max(...values),guessHit:guess!==null&&Math.round(guess)===person.deaths});}
    // The whole flight's health: no fight can be put into the wrong step here.
    const hurt=ended.map(run=>run.lost).filter(Number.isFinite);
    if(Number.isFinite(person.lost)&&hurt.length){const range=rangeOf(hurt,.1),guess=median(others(flight.mission,one=>one.flight.begins?null:one.person.lost));lost.push({...row,value:person.lost,pilots:hurt,middle:median(hurt),hit:inside(person.lost,range),guess,guessHit:guess!==null&&inside(person.lost,guessRange(guess,range.spread,.1))});}
    if(!person.steps.some(step=>step.quiet>=AWAY)&&ended.length){const values=ended.map(run=>run.seconds),range=rangeOf(values,5),guess=median(others(flight.mission,one=>one.flight.begins||one.person.steps.some(step=>step.quiet>=AWAY)?null:one.person.seconds));
      seconds.push({...row,value:person.seconds,pilots:values,middle:median(values),hit:inside(person.seconds,range),guess,guessHit:guess!==null&&inside(person.seconds,guessRange(guess,range.spread,5)),off:apart(person.seconds,median(values),5),guessOff:guess===null?null:apart(person.seconds,guess,5)});}
  }
  const share=(rows,key)=>rows.length?rows.filter(row=>row[key]).length/rows.length:null;
  return Object.fromEntries(Object.entries({deaths,outcome,seconds,lost}).map(([key,rows])=>[key,{rows,n:rows.length,hit:share(rows,'hit'),guessHit:share(rows,'guessHit'),rank:key==='outcome'?null:rankCorrelation(rows.map(row=>[row.value,median(row.pilots)]))}]));
}
