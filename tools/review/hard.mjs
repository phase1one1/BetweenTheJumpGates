// How close a mission is, as a range: the same mission flown by weak, average and strong hands (tools/playtest/skill.mjs), by a pilot who does
// nothing, and in an escort by one who never fires. The result is margins and a verdict by the limits in limits.json under "hard".
// It is a yardstick and no copy of a person: how a mission feels stays the owner's word (docs/plans/harness-loop-20261226.md). The calibration found
// that test pilots do not foretell what people lose in a fight, so every verdict says that it is theirs. “Too hard” for them has also been a mission
// that could not be won at all, because the ships to be shot at had left.
// Run through scripts/mission-hard.mjs. One JSON argument: {missions:[ids], seeds, jobs, ship:'chapter'|'past'|'best', folder, label}
import {existsSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {harnessHash} from '../playtest/version.mjs';
import {clearOld} from './frozen.mjs';
import {missionById} from '../playtest/mission-start.mjs';
import {compactOf,preferOf} from '../playtest/past.mjs';
import {exitsOf,leavesOf} from '../playtest/mechanics.mjs';
import {ORDER} from '../playtest/skill.mjs';
import {median} from '../playtest/shared.mjs';
import {flyAll,pastSave,read} from './flights.mjs';
import {numbersOf,samplesOf} from './numbers.mjs';
import {measure} from './rules.mjs';
import {mainCheckout} from './owner-log.mjs';
import limits from './limits.json' with {type:'json'};

const SHIPS=['chapter','past','best'],AT_MOST=4;
/** {median, low, high} of what is known, or null. */
export function spread(values){const known=values.filter(value=>value!==null&&value!==undefined);return known.length?{median:Math.round(median(known)*1000)/1000,low:Math.min(...known),high:Math.max(...known)}:null;}

/** A step whose clock the pilot races. Where he has to hold out, the clock running down is the way to win. */
const races=node=>!!node.timeout&&!leavesOf(node.objective).some(item=>['defend','wait'].includes(item.type));
/** How close a step was: the least of the pilot's health, the charge's health and the clock. 0 when the step was lost. Null when nothing was measured. */
export function marginOf(row,definition){
  if(row.ended==='failed')return 0;
  const known=[row.least,row.ward,races(definition.nodes[row.step])?row.clock:null].filter(value=>value!==null&&value!==undefined);
  return known.length?Math.min(...known):null;
}
/** The rows of a flight as the verdict needs them: the numbers, how each step ended, how long there was a fight, and whether nobody had his hands
 *  on the stick for most of it. `ward` is only what loses the step here: a wingman, or a ship that the script damages, is no margin. */
export function stepsOf(run,definition){
  const more=measure(run,definition);
  return numbersOf(run,definition).steps.map((row,i)=>{const {ended,busy,at,to}=more[i],holds=samplesOf(run,more[i]).map(one=>one.holds).filter(value=>value!==undefined);
    return {...row,ward:holds.length?Math.min(...holds):null,ended,busy,idle:!!run.idleFrom&&to-Math.max(at,run.idleFrom)>=.8*(to-at)};});
}

/** The verdict in words. `by`: {weak,average,strong}, each a list of {won, margin} of usable flights. `nothing`: how it ended for whoever did
 *  nothing or never fired, [{who, won}]. Says "not known" rather than guess. */
export function verdictOf(by,nothing,hard){
  const open=nothing.filter(row=>row.won);
  if(open.length)return {word:'wide open',why:`${[...new Set(open.map(row=>row.who))].join(' and ')} wins it`};
  const short=ORDER.filter(name=>by[name].length<hard.flights);
  if(short.length)return {word:'not known',why:`fewer than ${hard.flights} usable flights with ${short.join(', ')} hands`};
  const won=name=>by[name].filter(row=>row.won).length,all=name=>won(name)===by[name].length,of=name=>`${won(name)} of ${by[name].length}`;
  const range=name=>spread(by[name].map(row=>row.margin)),weak=range('weak'),strong=range('strong');
  if(won('strong')/by.strong.length<hard.strongWins){
    // Others win more often than he does: then it is not the hands that decide it.
    const better=ORDER.find(name=>won(name)/by[name].length>won('strong')/by.strong.length+1e-9);
    return better?{word:'not known',why:`the strong pilot wins ${of('strong')}, but the ${better} one ${of(better)}, so something other than skill decides it`}:{word:'too hard for the test pilots',why:`not even the strong one can do it (${of('strong')}). Look for a fault of the mission first: something that nobody can do. It does not say that people find it hard`};
  }
  if(!weak||!strong)return {word:'not known',why:'no margin was measured'};
  if(all('weak')&&weak.low>=hard.easyMargin)return {word:'too easy for the test pilots',why:`the weak pilot always wins and never falls below ${Math.round(weak.low*100)} % (limit ${Math.round(hard.easyMargin*100)} %)`};
  if(weak.high<strong.low)return {word:'in range for the test pilots',why:`the weak pilot wins ${of('weak')} with ${Math.round(weak.median*100)} % to spare, the strong one ${of('strong')} with ${Math.round(strong.median*100)} %`};
  return {word:'not known',why:`skill makes no clear difference, the hands overlap: weak ${of('weak')} with ${Math.round(weak.low*100)} to ${Math.round(weak.high*100)} % to spare, strong ${of('strong')} with ${Math.round(strong.low*100)} to ${Math.round(strong.high*100)} %`};
}
// The flights cannot show who won such a step, only what it cost.
const SAME_WAY={word:'not decided here',why:'won or lost, the story goes on the same way'};
/** Does weak <= average <= strong hold? By flights won, and by the median margin. Null when a hand has no flights. */
export function inOrder(by){
  if(ORDER.some(name=>!by[name].length))return null;
  const wins=ORDER.map(name=>by[name].filter(row=>row.won).length/by[name].length),margins=ORDER.map(name=>median(by[name].map(row=>row.margin)));
  const up=list=>list.every((value,i)=>!i||value===null||list[i-1]===null||value>=list[i-1]-1e-9);
  return {wins:up(wins),margins:up(margins)};
}
// A flight that broke off, or that never came to an end, says nothing about who wins.
// One who gave up because he was shot down again and again has lost, though the mission would let him go on.
const beaten=run=>/shot down/.test(run.done??'');
const unusable=run=>run.usable===false?run.why??'its pilot failed':run.stopped?'it crashed':run.status==='not offered'?'it was not offered':null;

/** Everything about one mission from its flights: {whole, steps, flights}. */
export function judge(runs,definition,hard=limits.hard){
  const good=runs.filter(run=>run.steps&&!unusable(run)),skilled=good.filter(run=>run.job.kind==='skill'),rows=new Map(good.map(run=>[run,stepsOf(run,definition)]));
  const bySkill=(list,of)=>Object.fromEntries(ORDER.map(name=>[name,list.filter(run=>run.skill===name).flatMap(of)]));
  const fought=Object.keys(definition.nodes).filter(id=>skilled.some(run=>rows.get(run).some(row=>row.step===id&&row.busy>=hard.foughtSeconds)));
  const steps=fought.map(id=>{
    const of=run=>rows.get(run).map(row=>row.ended==='open'&&beaten(run)?{...row,ended:'failed'}:row).filter(row=>row.step===id&&['done','failed'].includes(row.ended)).slice(0,1).map(row=>({...row,clock:races(definition.nodes[id])?row.clock:null,won:row.ended==='done',margin:marginOf(row,definition)}));
    const by=bySkill(skilled,of),escort=leavesOf(definition.nodes[id].objective).some(item=>item.type==='escort');
    // Whether the step was won without the pilot. One that he never came to an end with was not.
    const without=(kind,who,most=Infinity)=>good.filter(run=>run.job.kind===kind&&(kind!=='nothing'||run.job.letFail.includes(id))).flatMap(run=>rows.get(run).filter(row=>row.step===id&&(kind!=='idle'||row.idle)).slice(0,1).map(row=>({who,won:row.ended==='done'&&row.seconds<most})));
    const nothing=[...without('idle','a pilot who does nothing'),...without('nothing','a pilot who does nothing',hard.idleSeconds),...(escort?without('follower','a pilot who never fires'):[])];
    return {step:id,title:definition.nodes[id].title,kind:definition.nodes[id].objective.type,by,...(exitsOf(definition.nodes[id]).failed.length?{nothing,order:inOrder(by),verdict:verdictOf(by,nothing,hard)}:{nothing:[],order:null,verdict:SAME_WAY})};
  });
  const ended=run=>['success','failure'].includes(run.status)||beaten(run),whole=run=>ended(run)?[{won:run.status==='success',margin:run.status!=='success'?0:lowest(rows.get(run).filter(row=>fought.includes(row.step)).map(row=>marginOf(row,definition))),
    lost:sum(rows.get(run).map(row=>row.lost)),least:numbersOf(run,definition).least,ward:lowest(rows.get(run).map(row=>row.ward)),clock:null,deaths:run.deaths,seconds:run.seconds}]:[];
  const by=bySkill(skilled,whole),nothing=good.filter(run=>run.job.kind==='idle').map(run=>({who:'a pilot who does nothing',won:run.status==='success'}));
  return {whole:{by,nothing,order:inOrder(by),verdict:verdictOf(by,nothing,hard)},steps,
    flights:runs.map(run=>({name:run.name,status:run.status,done:run.done??null,seconds:run.seconds??null,deaths:run.deaths??null,unusable:unusable(run)}))};
}
const sum=values=>{const known=values.filter(value=>value!==null);return known.length?known.reduce((a,b)=>a+b,0):null;},lowest=values=>{const known=values.filter(value=>value!==null);return known.length?Math.min(...known):null;};

const percent=value=>value===null||value===undefined?'-':Math.round(value*100)+' %';
const range=(values,write)=>{const found=spread(values);return found?`${write(found.median)} (${write(found.low)} to ${write(found.high)})`:'-';};
export function linesOf(name,{by,nothing,order,verdict}){
  const lines=[`  ${name}: ${verdict.word.toUpperCase()}. ${verdict.why[0].toUpperCase()+verdict.why.slice(1)}.${order&&!(order.wins&&order.margins)?` The order weak, average, strong does not hold by ${[!order.wins&&'wins',!order.margins&&'margin'].filter(Boolean).join(' and ')}.`:''}`];
  for(const skill of ORDER){const rows=by[skill];
    lines.push(`    ${skill.padEnd(8)} won ${rows.filter(row=>row.won).length} of ${rows.length}`+(rows.length?`, lost ${range(rows.map(row=>row.lost),percent)}, least health ${range(rows.map(row=>row.least),percent)}, charge ${range(rows.map(row=>row.ward),percent)}${rows.some(row=>row.clock!==null)?`, clock left ${range(rows.map(row=>row.clock),percent)}`:''}, deaths ${range(rows.map(row=>row.deaths),String)}`:''));}
  for(const who of new Set(nothing.map(row=>row.who))){const rows=nothing.filter(row=>row.who===who);lines.push(`    ${who}: ${rows.some(row=>row.won)?'WINS':'does not win'} (${rows.length} flight${rows.length>1?'s':''})`);}
  return lines;
}

/** The newest White Star that a person flew, from the play log: the strongest ship on record. Null without a log. */
export function bestShip(folder=mainCheckout()){
  const file=join(folder,'logs/playtest/captain-v7.jsonl');if(!existsSync(file))return null;
  for(const line of readFileSync(file,'utf8').split('\n').reverse()){if(!line.includes('"hull":"white-star"'))continue;try{const row=JSON.parse(line);if(row.kind==='combat'&&row.ship)return row.ship;}catch{}}
  return null;
}
/** The flights that a mission needs: [{name, kind, …job}]. `steps`: the ones that were fought, once that is known. */
export function plan(definition,{seeds,steps=[]}){
  const each=Array.from({length:seeds},(_,i)=>i+1),flown=Object.values(definition.nodes);
  return [...each.flatMap(seed=>ORDER.map(skill=>({name:skill+'-'+seed,kind:'skill',player:'fighter',skill,seed}))),
    {name:'idle',kind:'idle',player:'idle',seed:1},
    ...(flown.some(node=>leavesOf(node.objective).some(item=>item.type==='escort'))?[{name:'follower',kind:'follower',player:'follower',seed:1}]:[]),
    // Hands off for one fought step, flown to by the average pilot: the idle one never comes past the first.
    ...steps.map(id=>({name:'nothing-'+id,kind:'nothing',player:'fighter',skill:'average',seed:1,letFail:[id]}))];
}

async function main({missions,seeds=3,jobs=2,ship='chapter',folder,label:revision='local'}){
  if(!SHIPS.includes(ship)){console.error('--ship is '+SHIPS.join(', '));process.exit(2);}
  const label=revision+'-'+harnessHash(),best=ship==='best'?bestShip():null;if(ship==='best'&&!best){console.error('No White Star is in the play log.');process.exit(2);}
  const flyThese=wanted=>flyAll(wanted.map(job=>['tools/playtest/mission-run.mjs',job]),Math.min(AT_MOST,jobs));
  const all=missions.map(missionById).map(definition=>{const at=join(folder,definition.id),out=join(at,label,ship);mkdirSync(out,{recursive:true});return {definition,at,out};});
  clearOld(folder);
  const saves=new Map(),compacts=new Map();
  // These pilots answer as the “order” pilot does. Where the way depends on a compact they hold the one that he has by then, or they would fly the way
  // of somebody who never had a patron.
  const compactFor=async(definition,out)=>{
    if(ship==='past'||!JSON.stringify(definition.nodes).includes('"compact":'))return [];
    if(!compacts.has(definition.id)){const save=join(out,'order.gz');compacts.set(definition.id,await pastSave(save,{character:'order',to:definition.id,label})?compactOf(read(save.replace('.gz','.story'))??[]):[]);}
    return compacts.get(definition.id);};
  const jobsFor=async({definition,out},more)=>{
    const save=join(out,'past.gz');if(ship==='past'&&!saves.has(out))saves.set(out,await pastSave(save,{character:'order',to:definition.id,label}));
    if(ship==='past'&&!saves.get(out))return [];
    const given=await compactFor(definition,out);
    return plan(definition,{seeds,...more}).map(row=>({...row,mission:definition.id,route:preferOf('order',definition),...(given.length&&{given}),label,out:join(out,row.name+'.json'),...(ship==='best'&&{ship:best}),...(ship==='past'&&{past:'order',save})}))
      .filter(job=>read(job.out)?.label!==label);};
  const runsIn=out=>readdirSync(out).filter(name=>name.endsWith('.json')).map(name=>read(join(out,name))).filter(run=>run?.label===label&&(run.job.kind!=='skill'||run.job.seed<=seeds));
  // All missions side by side, so that no processor waits for the last flight of one.
  await flyThese((await Promise.all(all.map(row=>jobsFor(row,{})))).flat());
  await flyThese((await Promise.all(all.map(row=>jobsFor(row,{steps:judge(runsIn(row.out),row.definition).steps.filter(step=>step.verdict!==SAME_WAY).map(step=>step.step)})))).flat());
  for(const {definition,at,out} of all){
    const found=judge(runsIn(out),definition),bad=found.flights.filter(row=>row.unusable),halfway=found.flights.filter(row=>!row.unusable&&row.status==='unfinished'&&!beaten(row)&&!/^(idle|nothing|follower)/.test(row.name));
    const lines=[`${definition.title} (${definition.id}, version ${definition.version}), ${ship==='best'?'the strongest ship a person flew':ship==='past'?'the chapter’s ship with a past':'the chapter’s ship'}, ${seeds} flight(s) for each hand, ${label}`,
      ...linesOf('The whole mission',found.whole),...found.steps.flatMap(step=>linesOf(`“${step.title}” (${step.step}, ${step.kind})`,step)),
      ...(bad.length?['  Not used: '+bad.map(row=>`${row.name}, ${row.unusable}`).join('; ')+'.']:[]),
      ...(halfway.length?['  Counted only for the steps they finished: '+halfway.map(row=>`${row.name} (${row.done})`).join('; ')+'.']:[]),
      '  Margins of test pilots, who do not foretell how hard people find it. They do not say how the mission feels, and nothing is tuned by them.'];
    console.log(lines.join('\n')+'\n');
    writeFileSync(join(at,`hard-${ship}.txt`),lines.join('\n')+'\n');writeFileSync(join(at,`hard-${ship}.json`),JSON.stringify({mission:definition.id,version:definition.version,label,ship,seeds,...found}));
  }
}
if(process.argv[1]===fileURLToPath(import.meta.url)){await main(JSON.parse(process.argv[2]));process.exit(0);}
