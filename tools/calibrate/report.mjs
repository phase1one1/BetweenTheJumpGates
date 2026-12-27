// Writes docs/reviews/harness-calibration-20261226.md from the play log and the flights of fly.mjs. The held-out part appears only with `held`.
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {readLog,AWAY,LEAST,TAGGED} from './log.mjs';
import {frozen} from './split.mjs';
import {gather} from './gather.mjs';
import {definitionsAt} from './versions.mjs';
import {folderOf,harness,scratch} from './fly.mjs';
import {root} from '../playtest/revisions.mjs';
import {partOf,sessionsOf} from '../playtest/parity/split.mjs';
import {median} from '../playtest/shared.mjs';
import {MEASURES,WIDER,otherRoad,paceSetBy,rankCorrelation,scoreFlights,scoreSteps,spread,stepsOf,sumUp} from './score.mjs';

export const FILE=join(root,'docs/reviews/harness-calibration-20261226.md');
const percent=value=>value===null?'-':Math.round(100*value)+' %',one=value=>value===null||!Number.isFinite(value)?'-':(Math.round(value*100)/100).toString(),clean=text=>String(text??'').replaceAll('|','/').replace(/\s+/g,' ').trim();
const show=(value,key)=>key==='lost'?one(value):String(Math.round(value));
/** Why a step was missed, as far as the two records show it. */
export function reasonFor(row,key){
  const longer=row.value>row.middle,stuck=(row.wrong??[]).filter(Boolean);
  if(key==='lost')return longer?'the person was hit more':'the pilot was hit more';
  if(!longer&&stuck.length)return `the pilot’s fault: ${clean(stuck[0])}`;
  if(!longer)return 'the pilot was slower; no fault on record';
  if(row.talk)return row.quietOf>=30?'a scene at a berth: the person read, shopped or was away':'a scene: the pilot reads for 3 s';
  if(row.quietOf>=.7*row.value&&row.value>=60)return `the person had nothing new for ${Math.round(row.quietOf)} s: in port, in a menu, or waiting`;
  return 'the person was slower; the log doesn’t say why';
}
const HEAD='| What | Steps (missions) | Pilots’ range holds the person | Plain guess | Guess by kind | Times apart: pilots / guess / by kind | Rank correlation (90 % range) |\n|---|---|---|---|---|---|---|';
function line(name,score){
  if(!score.n)return `| ${name} | 0 | not measured | - | - | - | - |`;
  const rank=spread(score.rows,rows=>rankCorrelation(rows.map(row=>[row.value,row.middle]))),gap=spread(score.rows,rows=>{const sum=sumUp(rows);return sum.hit-sum.guessHit;});
  return `| ${name} | ${score.n} (${score.missions}) | ${percent(score.hit)}${gap?` (${gap.map(value=>(value>0?'+':'')+Math.round(100*value)).join(' to ')} against the guess)`:''} | ${percent(score.guessHit)} | ${percent(score.kinHit)} | ${one(score.off)} / ${one(score.guessOff)} / ${one(score.kinOff)} | ${one(score.rank)}${rank?` (${rank.map(one).join(' to ')})`:''} |`;
}
/** Which way the pilots are off. */
function leaning(scores){
  const flown=scores.seconds.rows.filter(row=>!row.talk),talk=scores.seconds.rows.filter(row=>row.talk),hurt=scores.hurt.rows,count=(rows,of)=>rows.filter(of).length;
  return [flown.length&&`Which way they are off: in ${flown.length} flown steps the person took longer than the pilots’ middle flight in ${count(flown,row=>row.value>row.middle)}, less time in ${count(flown,row=>row.value<row.middle)}.`,
    hurt.length&&`Where somebody was hit (${hurt.length} steps) the pilots lost more health in ${count(hurt,row=>row.middle>row.value)}, less in ${count(hurt,row=>row.middle<row.value)}; the medians are ${one(median(hurt.map(row=>row.middle)))} for the pilots and ${one(median(hurt.map(row=>row.value)))} for the person.`,
    talk.length&&`In a scene (${talk.length}) the person stayed ${Math.round(median(talk.map(row=>row.value)))} s in the median, the pilots ${Math.round(median(talk.map(row=>row.middle)))} s.`].filter(Boolean).join(' ');
}
/** The tables of one part. `pool`: the steps of all usable flights, for the guesses. */
export function partText(rows,pool,everyone){
  const steps=rows.filter(row=>row.pilots.length).flatMap(stepsOf),usable=steps.filter(row=>!row.left),reached=usable.filter(row=>row.pilots.length),out=[],flown=rows.reduce((sum,row)=>sum+row.pilots.length,0),scores={};
  out.push(`${rows.length} flights of ${new Set(rows.map(row=>row.flight.mission)).size} missions, flown again ${flown} times. ${steps.length} steps: ${steps.filter(row=>row.left==='away').length} left out because nobody was at the controls, ${steps.filter(row=>row.left==='begun before the log').length} because the log began in them. Of the other ${usable.length} the pilots came to ${reached.length}; the rest they never reached, and nothing below speaks of those.`,'',HEAD);
  for(const [key,{name}] of Object.entries(MEASURES)){
    const all=scores[key]=scoreSteps(steps,key,pool);if(key==='seconds')out.push(line(name+', all steps',all));
    for(const [word,talk] of [['flown',false],['talk',true]]){const some=all.rows.filter(row=>row.talk===talk);if(key!=='lost'||!talk)out.push(line(name+', '+word,{...all,rows:some,...sumUp(some)}));}
    // Most steps have no fight, and there every guess of “nothing lost” is right. What counts is where somebody was hit.
    if(key==='lost'){const hurt=all.rows.filter(row=>!row.talk&&(row.value>=.02||row.middle>=.02));out.push(line('Health lost, flown steps in which the person or the pilots were hit',{...all,rows:hurt,...sumUp(hurt)}));scores.hurt={...all,rows:hurt,...sumUp(hurt)};
      const named=hurt.filter(row=>row.flight.time>=TAGGED);out.push(line('The same, only since 12 December, when fights began to name their step',{...all,rows:named,...sumUp(named)}));}
  }
  out.push('',leaning(scores),'');
  const whole=scoreFlights(rows,everyone);
  out.push('| Whole flights | Flights | Pilots | Plain guess | Rank correlation |','|---|---|---|---|---|',
    `| Outcome: most of the pilots’ flights end as the person’s did | ${whole.outcome.n} | ${percent(whole.outcome.hit)} | ${percent(whole.outcome.guessHit)} | - |`,
    `| Times shot down lies between the pilots’ least and most | ${whole.deaths.n} | ${percent(whole.deaths.hit)} | ${percent(whole.deaths.guessHit)} | ${one(whole.deaths.rank)} |`,
    `| Length in seconds, in the pilots’ range | ${whole.seconds.n} | ${percent(whole.seconds.hit)} | ${percent(whole.seconds.guessHit)} | ${one(whole.seconds.rank)} |`,
    `| Health lost in the whole flight, in the pilots’ range | ${whole.lost.n} | ${percent(whole.lost.hit)} | ${percent(whole.lost.guessHit)} | ${one(whole.lost.rank)} |`);
  return {text:out,scores,whole,steps};
}
const MISSED='| Part, flight | Step | What | Person | Pilots | Reason, where the records show one |\n|---|---|---|---|---|---|';
function misses(name,part,rows,most){
  const wrongOf=(row)=>rows.find(one=>one.flight===row.flight).pilots.map(run=>run.steps.find(step=>step.step===row.step)?.wrong);
  const list=['seconds','lost'].flatMap(key=>part.scores[key].rows.filter(row=>!row.hit&&!row.talk).sort((a,b)=>b.off-a.off).slice(0,key==='lost'?Math.floor(most/3):Math.ceil(most*2/3)).map(row=>({...row,key,wrong:wrongOf(row)})));
  return [...list.map(row=>`| ${name}, ${row.flight.key.slice(4,8)} ${row.mission} v${row.flight.version} | ${row.step} | ${row.key==='lost'?'health lost':'seconds'} | ${show(row.value,row.key)} | ${row.pilots.map(value=>show(value,row.key)).join(', ')} | ${reasonFor(row,row.key)} |`)];
}
export async function load(seeds=[1,2]){
  const split=frozen(),all=readLog(),usable=split.flights.filter(row=>!row.why),known=new Map();
  for(const flight of usable)known.set(flight,(await definitionsAt(flight.revision)).get(flight.mission));
  return {split,all,rows:gather(usable,all,{definitionOf:flight=>known.get(flight),folderOf,seeds})};
}
const only=score=>{const rows=score.rows.filter(row=>!row.talk);return {...score,rows,...sumUp(rows)};};
const verdict=(name,score)=>{if(!score.n)return `- ${name}: not measured.`;const better=score.hit-score.guessHit;return `- **${name}:** the pilots’ range holds the person in ${percent(score.hit)} of ${score.n} steps, a plain guess in ${percent(score.guessHit)}, a guess by kind of step in ${percent(score.kinHit)}. ${Math.abs(better)<.05?'No better than the guess.':better>0?(score.hit-score.kinHit>=.05?'Better than both guesses.':'Better than the plain guess, not than the guess by kind.'):'Worse than the guess.'}`;};
/** Worked out only after the held-out part had been looked at, because its first numbers looked too good. The scores above it are unchanged. */
function afterwards(parts,everyone){
  const out=['| Flown steps, by what sets their length | Part | Steps (missions) | Time: pilots / guess / by kind | Longest wait: pilots / guess / by kind |','|---|---|---|---|---|'],sums={};
  for(const [name,rows,part] of parts)for(const [by,words] of [['clock','the game’s own clock (`wait`)'],['ride','a ride (`travel`)'],['pilot','what the pilot does']]){
    const [time,quiet]=['seconds','quiet'].map(key=>sumUp(part.scores[key].rows.filter(row=>!row.talk&&paceSetBy(row)===by)));sums[name+by]={time,quiet};
    out.push(`| ${words} | ${name} | ${time.n} (${time.missions}) | ${percent(time.hit)} / ${percent(time.guessHit)} / ${percent(time.kinHit)} | ${percent(quiet.hit)} / ${percent(quiet.guessHit)} / ${percent(quiet.kinHit)} |`);}
  const roads=parts.map(([name,rows])=>{const away=rows.filter(otherRoad),same=scoreFlights(rows.filter(row=>!otherRoad(row)),everyone);return {name,away,same};});
  return {out,sums,roads};
}
export const ENOUGH=20,AHEAD=.05;
/** May a number of the pilots be used to foretell a person's? Fixed before the held-out part was looked at: at least ENOUGH steps, AHEAD of both
 * guesses, and an order that holds when whole missions are drawn again. */
export function usableFor(score){
  if(score.n<ENOUGH)return {ok:null,why:`only ${score.n} steps, ${ENOUGH} are needed`};
  const why=[],rank=spread(score.rows,rows=>rankCorrelation(rows.map(row=>[row.value,row.middle])));
  if(score.hit-score.guessHit<AHEAD)why.push('it is not ahead of the plain guess');if(score.hit-score.kinHit<AHEAD)why.push('it is not ahead of the guess by kind');
  if(!rank||rank[0]<=0)why.push('the order of the steps may be chance');
  return {ok:!why.length,why:why.join(', ')};
}
const answer=(what,score)=>{const {ok,why}=usableFor(score);return `${what}: ${ok===null?'not known ('+why+')':ok?'yes':'no ('+why+')'}`;};
export async function report({held=false,seeds=[1,2]}={}){
  const {split,all,rows}=await load(seeds),work=rows.filter(row=>row.flight.part==='work'),out=rows.filter(row=>row.flight.part==='held');
  const pool=rows.flatMap(row=>stepsOf({...row,pilots:[]})),a=partText(work,pool,rows),b=held?partText(out,pool,rows):null;
  if(held&&out.some(row=>row.missing)){console.error(`${out.reduce((sum,row)=>sum+row.missing,0)} held-out flights have not been flown; no look is taken at half of them.`);process.exit(1);}
  const waiting=work.reduce((sum,row)=>sum+row.missing,0),crashed=rows.filter(row=>row.crashed.length),session=sessionsOf(all.map(row=>row.time).filter(Boolean));
  const tuned=out.filter(row=>partOf(session.get(all.find(one=>one.time===row.flight.time).time),row.flight.time,row.flight.mission)==='fit').length;
  const main=b??a,where=b?'the held-out flights':'the work flights (the held-out part has not been looked at)';
  const later=afterwards([['work',work,a],...(b?[['held-out',out,b]]:[])],rows),last=later.roads.at(-1),own=later.sums[(b?'held-out':'work')+'pilot'];
  const brought=[...new Set(rows.map(row=>row.flight.revision))].map(hash=>{try{return JSON.parse(readFileSync(join(scratch,hash,'brought.json'),'utf8'));}catch{return null;}}).filter(Boolean);
  const unfinished=[...work,...(b?out:[])].flatMap(row=>row.pilots.filter(run=>run.status==='unfinished').map(run=>({row,run})));
  const text=['# How well the test pilots foretell what people lived through (2026-12-26)','',`Written by \`node tools/calibrate/run.mjs report${held?' --held':''} --seeds ${seeds.join(',')}\`. Harness ${harness}. Don’t edit it by hand.`,'','## In short','',`From ${where}:`,'',
    verdict('Seconds in a flown step',only(main.scores.seconds)),verdict('Longest wait in a flown step',only(main.scores.quiet)),verdict('Health lost in a flown step where somebody was hit',main.scores.hurt),
    `- **Outcome:** most of the pilots’ flights end as the person’s did in ${percent(main.whole.outcome.hit)} of ${main.whole.outcome.n} flights. Saying “won” every time is right in ${percent(main.whole.outcome.guessHit)}.`,
    `- **Can the pilots’ number stand for a person’s?** ${[answer('Time in flown steps',only(main.scores.seconds)),answer('waits in flown steps',only(main.scores.quiet)),answer('health lost where somebody was hit',main.scores.hurt)].join('; ')}. The rule (at least ${ENOUGH} steps, ${100*AHEAD} points ahead of both guesses, an order that is not chance) was written before the held-out part was looked at.`,
    `- **Read that “yes” with care (worked out after the look):** in ${main.scores.seconds.rows.filter(row=>!row.talk&&paceSetBy(row)!=='pilot').length} of the ${only(main.scores.seconds).n} flown steps the game’s clock or a ride sets the length, for anybody. In the ${own.time.n} steps where the pilot’s work sets it, the range holds the person’s time in ${percent(own.time.hit)} (guesses ${percent(own.time.guessHit)} and ${percent(own.time.kinHit)}) and the wait in ${percent(own.quiet.hit)} (guesses ${percent(own.quiet.guessHit)} and ${percent(own.quiet.kinHit)}).`,
    `- **Another story branch:** in ${last.away.length} of the ${main.whole.outcome.n} flights the pilots took a branch the person did not, so their steps are missing above and their outcomes compare two different stories. Without them the outcome agrees in ${percent(last.same.outcome.hit)} of ${last.same.outcome.n} flights; saying “won” is right in ${percent(last.same.outcome.guessHit)}.`,
    `- **Times shot down:** in the pilots’ range in ${percent(main.whole.deaths.hit)} of ${main.whole.deaths.n} flights, the guess is right in ${percent(main.whole.deaths.guessHit)}.`,'',
    '## How it was done','',
    `- **The person’s side:** ${split.flights.length} flights of numbered story missions in the play log, 28 November to 26 December, by two people. ${split.flights.filter(row=>!row.why).length} can be used. Left out: ${[...Map.groupBy(split.flights.filter(row=>row.why),row=>row.why.replace(/:.*/,''))].map(([why,list])=>`${list.length} (${why})`).join(', ')}.`,
    `- **The pilots’ side:** the \`fighter\` pilot with seeds ${seeds.join(' and ')}, in the game of that day, in the same ship, with the same answers where the log shows them. The game wrote its own play log of these flights too, so both sides are measured by the same instrument.`,
    `- **Range:** the least to the most of the ${seeds.length} seeds, ${WIDER} times wider at each end, plus 5 s or 0.1 of full health. **Plain guess:** the median of all steps of the other missions. **Guess by kind:** the same among talk steps or flown steps only. Both guesses get a range as wide as the pilots’. **Times apart:** the median factor between the person’s value and the pilots’ middle one, or the guess.`,
    `- **Held out:** ${split.held.join(', ')} (${out.length} flights), chosen by a hash of the mission’s name before any flight, and looked at once.`,
    `- **Left out of every table:** flights under ${LEAST} s, and steps in which nothing new came for ${AWAY} s, because nobody was at the controls.`,
    `- **Old games:** the harness is younger than ${brought.filter(row=>row.stood.length).length} of the ${brought.length} games. A few of its helpers were stood in for (\`tools/calibrate/older.mjs\`); the games themselves are unchanged.${crashed.length?` In ${crashed.length} flights at least one seed crashed.`:' No flight crashed.'}`,'',
    '## Work part','',...a.text,...(waiting?['',`${waiting} flights of this part have not been flown yet.`]:[]),''];
  if(b)text.push('## Held-out part','',...b.text,'');
  text.push('## Worked out after the look','','The first held-out numbers looked too good, so these two questions were asked of them afterwards. No score above was changed.','',...later.out,'',
    ...later.roads.map(({name,away,same})=>`- **${name}:** the pilots took another branch in ${away.length} flights${away.length?` (${[...Map.groupBy(away,row=>row.flight.mission)].map(([mission,list])=>`${mission} ${list.length}`).join(', ')}): the start of a pilot’s flight doesn’t carry the standing with a patron that opens the person’s branch`:''}. In the other ${same.outcome.n} the outcome agrees in ${percent(same.outcome.hit)}, whole-flight health in ${percent(same.lost.hit)} of ${same.lost.n} (guess ${percent(same.lost.guessHit)}).`),'');
  text.push('## The biggest misses','','Flown steps only; the scenes are summed up above.','',MISSED,...misses('work',a,work,b?5:12),...(b?misses('held-out',b,out,5):[]),'');
  text.push('## What the pilots could not finish','',unfinished.length?`${unfinished.length} of ${[...work,...(b?out:[])].reduce((sum,row)=>sum+row.pilots.length,0)} flights came to no end: `+[...Map.groupBy(unfinished,({row,run})=>`${row.flight.mission} v${row.flight.version} in “${run.steps.at(-1)?.step??'no step'}”, ${run.done}`)].map(([name,list])=>`${name} (${list.length})`).join(', ')+'.':'Every flight came to an end.','');
  text.push('## What this does not show','','- The person’s flights are few, and steps of one mission go together. The ranges in brackets draw whole missions again; they are wide.',
    '- The log doesn’t say who flew before 25 December, nor what a person did in port. A long step can be shopping.',
    `- ${tuned} of the ${out.length} held-out flights were flown in sessions whose dogfights had been used to fit the pilot’s aim. No step time or outcome of them was used.`,
    '- Before 12 December the log didn’t say in which step a fight was; those are placed by the time of day, and some will be in the step beside it.',
    '- Health lost counts only fights, as the log does, and its share uses the most health the log saw that ship with.',
    '- How a mission felt is not in here: `tools/calibrate/felt.json` holds the owner’s words, too few to score.','');
  writeFileSync(FILE,text.join('\n'));console.log(`Wrote ${FILE}: ${text.join('\n').split('\n').length} lines.`);
}
