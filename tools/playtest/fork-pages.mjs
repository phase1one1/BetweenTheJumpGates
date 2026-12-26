// The part of an evidence page about forks: one side-by-side table for each, one measured line, and what later missions show of it.
// Measurements only. No line here says whether a fork is good.
import {aftermath,differs,payoffs,payoffSeen,planForks} from './forks.mjs';
import {conditionOf,say} from './mission-routes.mjs';

const cell=text=>String(text||'none').replaceAll('|','/').replace(/\s+/g,' ').trim(),cut=(text,most)=>text.length>most?text.slice(0,most-1)+'…':text,clock=seconds=>`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
const letters='ABCDEFGH';
/** [{node,title,closed?,answers:[{id,label,run,after}],pairs:[[a,b,differences]]}] for the runs at hand. */
export function measureForks(definition,runs){
  return planForks(definition).forks.map(fork=>{
    const answers=fork.answers.map(answer=>{const run=runs.find(row=>row.name===answer.run&&row.player==='fighter');return {...answer,played:run,after:aftermath(run,fork.node,answer.id)};});
    const pairs=answers.flatMap((a,i)=>answers.slice(i+1).filter(b=>a.after&&b.after).map(b=>[a,b,differs(a.after,b.after)]));
    return {...fork,answers,pairs};
  });
}
const line=fork=>{
  if(fork.closed)return 'No way leads to this scene: '+fork.closed+'.';
  const missing=fork.answers.filter(row=>!row.after);if(!fork.pairs.length)return 'not measured: '+missing.map(row=>`“${row.label}” ${row.played?'was planned and never offered or reached':'not played'}`).join(', ')+'.';
  const name=answer=>letters[fork.answers.indexOf(answer)],all=[...new Set(fork.pairs.map(([,,found])=>found.join(' / ')))];
  const text=all.length===1?all[0]:fork.pairs.map(([a,b,found])=>`${name(a)} and ${name(b)}: ${found.join(' / ')}`).join('; ');
  const ends=new Set(fork.answers.filter(row=>row.after).map(row=>row.after.end));
  return text+'.'+(ends.size>1?' One of these runs did not end the same way, so rewards, standing and closing words also carry that.':'')+(missing.length?' Not reached: '+missing.map(row=>'“'+row.label+'”').join(', ')+'.':'');
};
export function forkLines(definition,runs){
  const forks=measureForks(definition,runs);if(!forks.length)return [];
  const lines=['','## Forks, side by side','','Every answer was played by the fighter from one start and seed, with the same answers before it. The rows say what a player could notice after giving it.'];
  for(const fork of forks){
    lines.push('',`### ${fork.title}`,'',`**Differs in: ${line(fork)}**`);if(fork.closed)continue;
    const start=fork.answers.find(row=>row.played)?.played.start?.given;if(start?.length)lines.push('','Start of these runs: '+start.map(say).join(', ')+'.');
    const row=(name,of)=>`| ${name} | ${fork.answers.map(answer=>answer.after?cell(of(answer.after)):'not measured').join(' | ')} |`,list=(items,most=8)=>items.slice(0,most).join('; ')+(items.length>most?`; and ${items.length-most} more`:'');
    lines.push('',`| | ${fork.answers.map((answer,i)=>`${letters[i]}. ${cell(answer.label)}`).join(' | ')} |`,`|---|${fork.answers.map(()=>'---').join('|')}|`,
      `| Offered when | ${fork.answers.map(answer=>cell(conditionOf(definition,{node:fork.node,id:answer.id})||'always')).join(' | ')} |`,
      row('Shown with it',after=>cut(after.shown,420)),row('Next scenes',after=>list(after.scenes,10)),row('Flies',after=>list(after.flying)),row('Beside or around',after=>list(after.beside)),row('Fights',after=>list(after.fights)),
      row('From here to the end',after=>clock(after.length)+(after.deaths?`, shot down ${after.deaths} times in the run`:'')),row('End',after=>after.end),row('Reward',after=>after.reward.join(', ')),row('Standing',after=>after.standing.join(', ')),row('Pull',after=>after.pull.join(', ')),
      row('Who will remember',after=>after.remembers.join(', ')),row('Closing words',after=>cut(after.closing,600)));
  }
  return lines;
}
/** What later missions show because of an answer here. `all`: the results of every mission. */
export function payoffLines(definition,definitions,all){
  const rows=payoffs(definitions).filter(row=>row.mission===definition.id&&row.claims);
  const forks=planForks(definition).forks;if(!forks.length)return [];
  const lines=['','## What later missions show because of an answer','','From the content: an answer sets a flag, and a scene of a later mission reads it. The last column is from a run of that later mission started with this answer given.'];
  if(!rows.length)return [...lines,'','No later mission reads a flag that a fork here sets.'];
  lines.push('','| Answer | Later mission, step | What changes there | On the screen |','|---|---|---|---|');
  for(const row of rows){
    const kind={voices:'words in the scene',hails:'a hail',branches:'another scene follows',enter:'ships are placed',events:'an event',choices:'an answer is offered'}[row.reader.kind]??row.reader.kind;
    lines.push(`| ${cell(row.label)} | ${row.later}, ${cell(definitions.find(item=>item.id===row.later).nodes[row.reader.node].title)} | ${kind}${row.reader.text?': “'+cell(cut(row.reader.text,170))+'”':''} | ${payoffSeen(row,all.filter(run=>run.mission===row.later))} |`);
  }
  const silent=forks.flatMap(fork=>fork.answers.map(answer=>({fork,answer}))).filter(({fork,answer})=>!rows.some(row=>row.node===fork.node&&row.id===answer.id));
  if(silent.length)lines.push('','No later mission shows anything for: '+silent.map(({answer})=>'“'+answer.label+'”').join(', ')+'.');
  return lines;
}
/** The rows of the index: each fork with its measured line. */
export const forkIndex=(definition,runs)=>measureForks(definition,runs).map(fork=>`| [${definition.id}](${definition.id}.md) | ${cell(fork.title)} | ${fork.answers.length} | ${cell(line(fork))} |`);
