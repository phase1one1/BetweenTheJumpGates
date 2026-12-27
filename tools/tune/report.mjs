// The page of a search in plain words (result.md), for somebody who wasn't there.
import {MEASURES} from './judge.mjs';

const num=value=>value===null||value===undefined?'not known':String(Math.round(value*100)/100),list=values=>values?.length?values.map(num).join(', '):'nothing measured';
const KIND={limit:'the time limit',wait:'the wait',hold:'the time to stay put',defence:'the time to hold out',count:'the number of enemy ships',toughness:'how much the enemies take',spacing:'when the wave comes',spawn:'how far off the enemies appear',distance:'how far to fly',wardSpeed:'the speed of the ships to be guarded'};
export const nameOf=(setting,definition)=>`${KIND[setting.kind]} of “${definition.nodes[setting.step]?.title??setting.step}”${setting.group?` (${setting.group})`:''}`;
const unit=setting=>setting.unit==='times'?'times the usual':setting.unit;
const share=what=>MEASURES[what].share;
const beforeAfter=(gain,what)=>!gain||gain.before===null&&gain.after===null?'not measured':`${num(gain.before)} before, ${num(gain.after)} after${share(what)?` (by luck alone: ${gain.luck===undefined?'not known':Math.round(100*gain.luck)+'%'})`:gain.spread===null?'':`, and up to ${num(gain.spread)} between one flight and another`}`;

/** `result`: of tune(). `more`: {target, planted (how many numbers), settings, fixed, others, spent, seconds, applied, allowed, joined, complete, command}. */
export function resultPage(definition,result,more){
  const kept=result.rounds.filter(row=>row.kept),out=[`# ${definition.title}: what the tuning loop did`,''],settings=new Map(more.settings.map(row=>[row.id,row]));
  out.push(`Mission \`${definition.id}\`, version ${definition.version}. Asked for: ${more.target??'whatever the flights show'}. ${more.spent.flown} flights this time, ${Math.max(1,Math.round(more.seconds/60))} min.`,'');
  if(more.planted)out.push(`**This was a test.** ${more.planted} number(s) of the mission were made worse on purpose before the search, and it wasn’t told which. Nothing here is about the real mission.`,'');
  out.push('## In short','');
  if(!more.complete)out.push(`The time was up before the search was done. The same command goes on: \`${more.command}\``,'');
  if(!kept.length)out.push(`Nothing was changed: ${result.stopped}.`);
  for(const row of kept)out.push(`- Change ${nameOf(row.setting,definition)} from ${row.from} to ${row.to} ${unit(row.setting)}. ${more.applied?.done?'It is in the mission file.':row.setting.tag==='difficulty'&&!more.allowed?'**A proposal only:** it changes how hard the mission is, and that is for the owner to decide.':row.setting.said?'**A proposal only:** the player is told this number, so the words have to change with it.':'Not in the mission file yet.'}`);
  if(kept.length)out.push('',`It stopped because ${result.stopped}.`);
  out.push('');
  for(const [i,row] of result.rounds.entries()){
    out.push(`## Round ${i+1}`,'',`**The problem.** ${row.target.saw??`${MEASURES[row.target.what].says} in “${definition.nodes[row.target.step]?.title}”`}. In the flights at the start: ${list(row.before)}${row.target.goal===null||row.target.goal===undefined?'':`; good enough is ${num(row.target.goal)}`}.`,'');
    if(row.tried.length)out.push('**What was tried.** '+row.tried.map(one=>`${nameOf(settings.get(one.setting),definition)}, from ${one.from} as far as ${one.far} ${unit(settings.get(one.setting))}: ${one.helped?'it helps':'no help'}`).join('; ')+'.','');
    if(row.kept){
      out.push(`**What won.** ${nameOf(row.setting,definition)}: ${row.from} → ${row.to} ${unit(row.setting)}. On flights the search had not seen: ${MEASURES[row.target.what].says}, ${beforeAfter(row.sure.gain,row.target.what)}.${row.sure.cleared?'':' **It is better, and still not good enough.**'}`,'');
      if(row.sure.whole)out.push(`The whole mission, flown with other seeds: ${row.sure.whole.map((flights,side)=>`${side?'after':'before'} ${flights.map(flight=>`${flight.status} in ${flight.seconds} s`).join(', ')}`).join('; ')}.`,'');
      if(row.setting.said)out.push(`**The player is told this number:** “${row.setting.said}”`,'');
      out.push('**What got worse.** Nothing beyond the tolerances in tools/tune/judge.mjs.','');
    }else out.push(`**Nothing was kept:** ${row.why}.${row.sure?.worse?.length?' What got worse: '+row.sure.worse.join('; ')+'.':''}`,'');
    if(row.sure?.unknown?.length)out.push(`**Not known.** ${row.sure.unknown.join('; ')}.`,'');
  }
  if(more.others?.length)out.push('## Also seen, and not for a number to mend','',...more.others.map(row=>`- ${row.saw}${row.trusted?'':' (this sort of finding has not earned trust yet)'}`),'');
  if(more.applied)out.push('## The mission file','',...(more.applied.done?[...more.applied.done.map(row=>`- ${row.file}, line ${row.line}: ${row.was} → ${row.is}`),'','Still to do by hand: `node tools/reports/write-mission-version-hashes.mjs`, `node tools/reports/write-quest-guide.mjs`, `node tools/reports/write-spec.mjs`, and the tests that pin the mission.']:[`Not changed. ${more.applied.why}.`]),'');
  if(kept.length&&!more.applied?.done)out.push('## The edit, for a person','',...result.changes.filter(change=>kept.some(row=>[row.setting.path??[],...row.setting.paths??[]].some(path=>path.join('.')===change.path.join('.')))).map(change=>`- \`${change.path.join('.')}\` becomes ${change.value}`),'');
  out.push('## What isn’t known','','- Whether a person likes it better. The numbers come from a test pilot.',
    ...(more.joined.numbers?[]:['- Health, and the health of what is guarded: those measurements are not joined yet, so a change that costs more of either would not be noticed unless it ends in a loss.']),
    ...(more.joined.ledger?[]:['- Which findings can be believed: there is no ledger yet, so every rule was taken at its word.']),
    ...(more.joined.skill?[]:['- How weaker and stronger pilots do: only one pair of hands has flown.']),'');
  out.push('## What could be moved','','| Number | Now | From | To | About |','|---|---|---|---|---|',...more.settings.map(row=>`| ${nameOf(row,definition).replaceAll('|','/')} | ${row.value} ${unit(row)} | ${row.low} | ${row.high} | ${row.tag}${row.said?', and the player is told it':''} |`),'');
  if(more.fixed.length)out.push('Not movable: '+[...new Set(more.fixed.map(row=>`${row.what} in “${definition.nodes[row.step]?.title}” (${row.why})`))].join('; ')+'.','');
  return out.join('\n');
}
