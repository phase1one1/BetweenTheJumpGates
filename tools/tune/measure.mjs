// What the search knows of a flight, from the harness around it. The only file here that touches the other parts of the harness, so that they
// can be joined in one place. Each is used when it is there:
//   tools/review/numbers.mjs   numbersOf(run, definition): health, ward, clock, whether the flight is usable (part 3 of the plan)
//   run.usable, run.why        whose fault a failed flight was (part 2)
//   tools/review/ledger.mjs    which sorts of finding have earned to be believed (part 4). Without it every rule is taken at its word.
//   tools/playtest/skill.mjs   weak, average and strong hands (part 3)
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {RULES,measure} from '../review/rules.mjs';
import {isFlown,paceOf} from '../playtest/mechanics.mjs';
import {MARGIN,MEASURES} from './judge.mjs';
import limits from '../review/limits.json' with {type:'json'};

const join=async file=>{const url=new URL(file,import.meta.url);return existsSync(fileURLToPath(url))?import(url):null;};
const numbers=await join('../review/numbers.mjs'),ledger=await join('../review/ledger.mjs'),skill=await join('../playtest/skill.mjs');
export const joined={numbers:!!numbers?.numbersOf,ledger:!!ledger?.trusts,skill:!!skill?.SKILLS};
/** The hands of each flight of a group, in turn. The same on both sides of a comparison. */
export const HANDS=joined.skill?['average','weak','strong']:[undefined];

const records=ledger?.recordsOf?.(),trusted=(rule,row)=>!joined.ledger||ledger.trusts(records,ledger.keyOf(rule,row.kind),limits);
const clockLeft=(node,row)=>node.timeout&&!node.clockFrom&&row.ended==='done'?Math.max(0,1-row.seconds/node.timeout):null;
/** A result of mission-run.mjs as the search wants it (judge.mjs says how it looks). */
export function flightOf(run,definition,{definitions=[definition]}={}){
  const player=run.player,common={seed:run.seed,player,status:run.status,crashed:!!run.stopped};
  if(!run.steps?.length)return {...common,usable:false,why:run.why??run.stopped??'the flight left no steps',won:null,steps:[],findings:[]};
  const known=joined.numbers?numbers.numbersOf(run,definition):null,rows=measure(run,definition),usable=known?.usable??run.usable??!run.stopped;
  // The numbers of a step that came twice are those of the same visit: by their order.
  const count=new Map(),numberOf=node=>{const i=count.get(node)??0;count.set(node,i+1);return known?.steps.filter(row=>row.step===node)[i];};
  const steps=rows.map(row=>{
    const node=definition.nodes[row.node],pace=paceOf(node),its=numberOf(row.node),died=(run.diedIn??[]).filter(death=>death.at>=row.at&&death.at<row.to).length;
    return {step:row.node,title:row.title,ended:row.ended,seconds:row.seconds,waits:pace==='pilot'?0:row.waited,still:row.still,travel:row.travel,
      lost:its?.lost??null,least:its?.least??null,ward:its?.ward??null,deaths:its?.deaths??died,clock:its?.clock??clockLeft(node,row)};
  });
  const findings=[];
  if(player!=='idle'&&usable)for(const rule of RULES){
    let found;try{found=rule({definition,definitions,runs:[run],log:[],limits,waivers:[],cardOf:()=>null});}catch(error){findings.push({key:'error/'+rule.name,step:null,saw:error.message,trusted:false});continue;}
    // Of one flight: that nobody has been in a step is no finding, and neither is what the neighbouring missions ask. Neither can a flight change.
    if(found.id==='repeats')continue;
    for(const row of found.blocks)if(steps.some(step=>step.step===row.step)&&!/^“.*”: nobody has flown it/.test(row.saw))findings.push({rule:found.id,kind:row.kind??null,key:[found.id,row.kind,row.step].filter(Boolean).join('/'),step:row.step,saw:row.saw,trusted:trusted(found.id,row)});
  }
  const won=['success','scene over'].includes(run.status)?true:['failure','scene lost','unfinished'].includes(run.status)?false:null;
  return {...common,usable,why:usable?null:known?.why??run.why??run.stopped??'not usable',won,seconds:run.seconds,deaths:run.deaths??0,least:known?.least??null,steps,findings};
}

/** What is good enough for a target, from the limits of the review. */
export function goalOf(what,node){
  return {waits:paceOf(node)==='hold'?limits.holdSeconds:limits.waitSeconds,still:limits.noInputSeconds,travel:limits.travelSeconds,done:1,clock:MARGIN,least:MARGIN,ward:MARGIN,idle:0}[what];
}
/** The targets that these flights show, the worst first: what is over a limit in most of them, and what nobody got done.
 * `found`: findings that no number of a mission can mend, for the page. */
export function targetsIn(flights,definition){
  const rows=[],usable=flights.filter(flight=>flight.usable&&flight.player!=='idle');
  for(const id of new Set(usable.flatMap(flight=>flight.steps.map(row=>row.step)))){
    const node=definition.nodes[id];if(!isFlown(node))continue;
    const seen=usable.map(flight=>flight.steps.findLast(row=>row.step===id)).filter(Boolean),done=seen.filter(row=>row.ended==='done'),say=(what,excess,saw)=>rows.push({what,step:id,goal:goalOf(what,node),excess,saw:`“${node.title}”: ${saw}`});
    if(seen.length>=2&&!done.length&&seen.every(row=>row.ended==='failed')){say('done',100,`none of ${seen.length} test pilots got it done`);continue;}
    if(!done.length)continue;
    const over=(what,unit)=>{const list=done.map(row=>row[what]).filter(value=>value!==null).sort((a,b)=>a-b),most=list[list.length>>1],goal=goalOf(what,node);if(most>goal)say(what,most/goal,`${MEASURES[what].says}: ${Math.round(most)} ${unit}, and the limit is ${goal} ${unit}`);return most>goal;};
    over('waits','s')||over('still','s');over('travel','s');
    const left=done.map(row=>row.clock).filter(value=>value!==null);if(left.length&&Math.min(...left)<MARGIN)say('clock',1+MARGIN-Math.min(...left),`only ${Math.round(100*Math.min(...left))}% of the time limit was left`);
  }
  return rows.sort((a,b)=>b.excess-a.excess);
}
/** What the rules found and no number can mend. */
export const othersIn=(flights,targets)=>[...new Map(flights.flatMap(flight=>flight.findings).filter(row=>!['budgets','beyond','error'].includes(row.rule??'error')&&!targets.some(target=>target.step===row.step&&target.saw===row.saw)).map(row=>[row.key,row])).values()];
/** The number behind a finding of a rule. */
const RULE={budgets:'waits',beyond:'done','hands-off':'idle'};
/** A target from the command line: `waits@step`, `done@step`, `least@step=0.3`, or a rule that found something: `beyond@step`. */
export function targetFrom(text,definition){
  const [,asked,step,goal]=/^([a-z-]+)@([\w-]+)(?:=([\d.]+))?$/.exec(text)??[],what=RULE[asked]??asked;
  if(!what||!MEASURES[what])throw Error(`A target is <number>@<step>, or <number>@<step>=<goal>. The numbers: ${Object.entries(MEASURES).map(([id,row])=>`${id} (${row.says})`).join(', ')}.`);
  const node=definition.nodes[step];if(!isFlown(node))throw Error(`${definition.id} has no flown step “${step}”. Its flown steps: ${Object.entries(definition.nodes).filter(([,row])=>isFlown(row)).map(([id,row])=>`${id} (${row.title})`).join(', ')}.`);
  if(!joined.numbers&&['least','ward','lost'].includes(what))throw Error(`${what} is not measured yet: it needs tools/review/numbers.mjs.`);
  return {what,step,goal:goal===undefined?goalOf(what,node):+goal,saw:`“${node.title}”: ${MEASURES[what].says}`};
}
