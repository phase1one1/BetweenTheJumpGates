// The evidence pages: node tools/playtest/mission-pages.mjs <results folder> <pages folder>
// One page for each mission and contract kind, and an index that opens with how many were evaluated. Everything on a page was on the
// player's screen or in the tape of a run; what nobody looked at is written down as such.
import {mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join,relative} from 'node:path';
import {missions,chapterOf,shipFor,loadoutName} from './mission-start.mjs';
import {conditionOf,forkAnswers,say} from './mission-routes.mjs';
import {forkIndex,forkLines,payoffLines} from './fork-pages.mjs';
import {labelsOf} from './version.mjs';
import {MISSION_HABITS} from './mission-player.mjs';
import {verdicts} from './mission-verdicts.mjs';
import {trustNote} from './trust.mjs';

const clock=seconds=>`${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,'0')}`,cut=(text,most)=>text.length>most?text.slice(0,most-1)+'…':text;
export const read=folder=>readdirSync(folder).filter(name=>name.endsWith('.json')&&name!=='last.json').map(name=>({file:name,...JSON.parse(readFileSync(join(folder,name),'utf8'))})).filter(row=>row.mission);
/** What stopped a run that did not succeed: the player, the harness, the game, or unknown. Unknown unless there is evidence. */
export function stoppedBy(run){
  if(['success','declined'].includes(run.status))return null;
  const known=verdicts.find(row=>row.mission===run.mission&&(!row.player||row.player.split(' ').includes(run.player))&&(!row.step||run.steps.some(step=>step.title===row.step)));
  if(known)return {who:known.who,why:known.why};
  if(run.stopped)return {who:'harness',why:'the run crashed: '+run.stopped.slice(0,160)};
  if(run.status!=='failure')return {who:'unknown',why:`${run.done} at the step “${run.steps.at(-1)?.title??'before the offer'}”`};
  // A failed job is the player's when they were in a fight they were losing, or did not fight on purpose.
  const lost=Object.entries(run.wards).filter(([,hull])=>hull<=0).map(([name])=>name);
  if(['idle','follower'].includes(run.player))return {who:'player',why:'by design: this player never fires'};
  if(/^gave up|time limit/.test(run.done))return {who:'unknown',why:`${run.done} at the step “${run.steps.at(-1)?.title}”`};
  if(run.deaths)return {who:'player',why:`shot down ${run.deaths} time${run.deaths>1?'s':''} (${run.fights} fights, first contact at ${clock(run.firstContact??0)})`};
  if(run.fights&&run.threatSeconds>5)return {who:'player',why:`fought ${run.fights} time${run.fights>1?'s':''} for ${run.threatSeconds} s and lost what the job was about${lost.length?': '+lost.join(', '):''}`};
  if(run.steps.some(step=>/lapsed|ran out|too late/i.test(step.title)))return {who:'unknown',why:'the time ran out before the player did the step'};
  return {who:'unknown',why:'failed with no fight on the screen'};
}
export function summary(definition,runs){
  const answers=forkAnswers(definition),ended=runs.filter(run=>run.status!=='unfinished'),taken=new Set(ended.flatMap(run=>run.choices.filter(row=>row.forks>1).map(row=>row.node+'/'+row.id)));
  const steps=new Set(runs.flatMap(run=>run.steps.map(step=>step.title))),all=Object.values(definition.nodes),unseen=all.filter(node=>!steps.has(node.title));
  const missing=answers.filter(row=>!taken.has(row.node+'/'+row.id)),count=id=>runs.reduce((sum,run)=>sum+(run.checks.find(row=>row.id===id)?.chances??0),0),found=id=>runs.reduce((sum,run)=>sum+(run.checks.find(row=>row.id===id)?.findings.length??0),0);
  const won=runs.some(run=>run.status==='success'),status=!runs.length||!runs.some(run=>run.offer)?'not evaluated':won&&!missing.length?'evaluated':'partly evaluated';
  const why=[definition.retired?'retired: the game never offers it':!runs.length?'no run':'',runs.length&&!runs.some(run=>run.offer)?'the offer was never found on the screen':'',!won&&runs.length?'no player finished it':'',missing.length?`${missing.length} of ${answers.length} answers never taken to an end`:''].filter(Boolean).join('; ');
  return {id:definition.id,status,why,runs,ended,won,answers,taken,missing,unseen,count,found};
}
function timeline(run){
  const rows=[...run.steps.map(step=>({at:step.at,text:`**${step.title}**${step.panel?` — panel: “${cut(step.panel,170)}”`:''}${step.clock?` — clock: “${cut(step.clock,60)}”`:''}`})),
    ...run.choices.map(row=>({at:row.at,text:`answers “${row.label}”`})),...run.log.filter(row=>!/^answers|^opens/.test(row.what)).map(row=>({at:row.at,text:row.what})),
    ...run.quiet.map(([at,seconds])=>({at,text:`_quiet for ${Math.round(seconds)} s_`}))].sort((a,b)=>a.at-b.at);
  // The same thing again and again is one line.
  const lines=[];let kept=0;for(const row of rows){const same=lines.at(-1);if(same&&same.key===row.text.replace(/[\d.]+/g,'#')){same.times++;continue;}lines.push({key:row.text.replace(/[\d.]+/g,'#'),times:1,...row});if(++kept>=45)break;}
  return lines.map(row=>`- ${clock(row.at)} ${row.text}${row.times>1?` (${row.times} times)`:''}`);
}
export function page(definition,runs,folder,all=runs){
  const it=summary(definition,runs),{loadout,rank}=shipFor(definition),lines=[`# ${definition.title}`,'',`\`${definition.id}\` version ${definition.version}, chapter ${chapterOf(definition)}. **${it.status}**${it.why?': '+it.why:''}.`,'',
    `Ship: ${loadoutName(loadout)}${rank?', combat rank '+rank:''}. Every run starts docked at the contact and nothing is placed after that.`,
    'Make the runs again: `node scripts/playtest.mjs missions '+definition.id+' --players '+([...new Set(runs.map(run=>run.player))].join(',')||'fighter')+'`.',''];
  if(!runs.length)return lines.join('\n')+'\n';
  lines.push('## Runs','','| Player | Route | End | Time | Deaths | Fights | Longest quiet | Standing before | Stopped by |','|---|---|---|---|---|---|---|---|---|');
  for(const run of runs){const by=stoppedBy(run),standing=Object.entries(run.standing??{}).filter(([,value])=>value).map(([name,value])=>name+' '+value).join(', ')||'none';
    lines.push(`| ${run.player} | ${run.name}${run.start?.given?' (started with '+run.start.given.map(say).join(', ')+')':''} | ${run.status}${run.status==='unfinished'?' ('+run.done+')':''} | ${clock(run.seconds)} | ${run.deaths} | ${run.fights} | ${Math.round(run.quietLongest)} s | ${standing} | ${by?`${by.who}: ${by.why}`:''} |`);}
  const best=runs.find(run=>run.status==='success')??runs.toSorted((a,b)=>b.steps.length-a.steps.length)[0];
  if(best.offer)lines.push('','## What the player is told','',cut(best.offer,900));
  lines.push('',`## What happened (${best.player}, ${best.name})`,'',...timeline(best));
  if(it.answers.length){
    lines.push('','## Answers','','| Scene | Answer | What the screen showed with it | Taken to an end |','|---|---|---|---|');
    for(const row of it.answers){const said=runs.flatMap(run=>run.choices).find(choice=>choice.node===row.node&&choice.id===row.id),ends=it.ended.filter(run=>run.choices.some(choice=>choice.node===row.node&&choice.id===row.id));
      lines.push(`| ${row.title} | ${row.label} | ${said?cut(said.shown.replaceAll('|','/'),260):''} | ${ends.length?ends.map(run=>`${run.status} (${run.player})`).filter((text,i,all)=>all.indexOf(text)===i).join(', '):'**no**, '+(tried=>tried?'tried '+tried+' times':'not tried')(runs.filter(run=>run.job.targets?.includes(row.node+'/'+row.id)).length)+(needs=>needs?'. Not reachable from a fresh start; needs '+needs:'')(conditionOf(definition,row))} |`);}
  }
  if(!definition.contract)lines.push(...forkLines(definition,runs),...payoffLines(definition,missions.filter(row=>!row.contract&&!row.retired),all));
  const shown=runs.filter(run=>run.resultText);
  if(shown.length){lines.push('','## Result screen','');const seen=new Set();for(const run of shown){const text=cut(run.resultText,700);if(seen.has(text))continue;seen.add(text);lines.push(`- ${run.status}, ${run.player}, ${run.name}: ${text}`);if(seen.size>=4)break;}}
  lines.push('','## Checks','','| Check | Chances | Findings |','|---|---|---|',...(runs[0]?.checks??[]).map(({id,title})=>`| ${title} | ${it.count(id)||'0: not evaluated'} | ${it.found(id)} |`));
  const findings=runs.flatMap(run=>run.checks.flatMap(check=>check.findings.map(row=>({...row,run}))));
  if(findings.length){lines.push('','## Findings','');const seen=new Set();for(const row of findings){const key=row.check+row.saw.replace(/[\d.]+/g,'#');if(seen.has(key))continue;seen.add(key);
    lines.push(`- **${row.check}** at ${clock(row.at)}, ${row.run.player}: ${row.saw} Replay: \`node scripts/playtest.mjs replay ${folder}/${row.run.file} --at ${row.at}\``);if(row.before?.length)lines.push(...row.before.slice(-4).map(change=>`  - ${clock(change.at)} ${change.area}: “${cut(change.now||'gone',110)}”`));if(seen.size>=8)break;}}
  if(it.unseen.length)lines.push('','## Steps nobody saw','',it.unseen.map(node=>'“'+node.title+'”').join(', ')+'.');
  lines.push('','## Not looked at here','','Pictures, reading by a person or a reader, wingmates, controller, and how hard it is. Difficulty is the owner’s to judge. '+trustNote());
  return lines.join('\n')+'\n';
}
if(process.argv[1]?.endsWith('mission-pages.mjs')){
  const [,,from,to]=process.argv,all=read(from),index=[],labels=labelsOf(all);
  // Results of two versions say nothing together.
  if(labels.length!==1||labels[0].label==='no label'){console.error('These results cannot make one set of pages: '+(labels.map(row=>row.runs+' runs of '+row.label).join(', ')||'no runs')+'.');process.exit(1);}
  mkdirSync(to,{recursive:true});
  for(const definition of missions){
    const name=definition.id,runs=all.filter(run=>run.mission===definition.id);writeFileSync(join(to,name+'.md'),page(definition,runs,relative(process.cwd(),from),all));index.push({name,definition,...summary(definition,runs)});}
  const tally=status=>index.filter(row=>row.status===status).length,who=row=>{const by=row.runs.filter(run=>run.status!=='success'&&!['idle','follower'].includes(run.player)).map(stoppedBy)[0];return row.won||!by?'':by.who+': '+by.why;};
  const total=id=>index.reduce((sum,row)=>sum+row.count(id),0);
  const calm=all.filter(run=>['idle','follower'].includes(run.player)),hull=run=>Object.entries(run.wards).map(([name,value])=>name+' '+value+'%').join(', ')||'none marked';
  writeFileSync(join(to,'README.md'),['# Mission evidence pages','',`${index.length} subjects: ${tally('evaluated')} evaluated, ${tally('partly evaluated')} partly evaluated, ${tally('not evaluated')} not evaluated. Only an evaluated page can carry a pass.`,'',
    `Made by \`node scripts/playtest.mjs missions\` from ${all.length} runs, all of version \`${labels[0].label}\` (game revision, then the harness). Chances: way-back ${total('way-back')}, step-clear ${total('step-clear')}, mark-stays ${total('mark-stays')}.`,'',
    '| Page | Status | Runs | Success | Answers taken to an end | Way back | Step clear | Findings | If never won, stopped by |','|---|---|---|---|---|---|---|---|---|',
    ...index.map(row=>`| [${row.name}](${row.name}.md) | ${row.status} | ${row.runs.length} | ${row.runs.filter(run=>run.status==='success').length} | ${row.taken.size} of ${row.answers.length} | ${row.count('way-back')} | ${row.count('step-clear')} | ${row.runs.reduce((n,run)=>n+run.checks.reduce((sum,check)=>sum+check.findings.length,0),0)} | ${who(row)} |`),'','## The players','',
    ...Object.entries(MISSION_HABITS).map(([name,habit])=>`- **${name}**: aim wanders ${habit.wander} degrees, reacts after ${habit.lag} s${habit.holdsFire?', never fires':''}${habit.idles?', does nothing at all once beside the ship to protect':''}${habit.detour?', once or more on the way: '+habit.detour:''}.`),'',
    '## Forks','','What differs between the answers of each fork, measured from the same start. The tables are on the mission pages.','','| Page | Scene | Answers | Differs in |','|---|---|---|---|',
    ...missions.filter(row=>!row.contract&&!row.retired).flatMap(row=>forkIndex(row,all.filter(run=>run.mission===row.id))),'',
    '## A pilot who never fires','','The ward must be lost. “Saved” rows need a look.','','| Mission | Player | End | Wards at the end |','|---|---|---|---|',
    ...calm.map(run=>`| ${run.mission} | ${run.player} | ${run.status==='success'?'**saved**':run.status} | ${hull(run)} |`)].join('\n')+'\n');
  console.log(`${index.length} pages in ${to}: ${tally('evaluated')} evaluated, ${tally('partly evaluated')} partly, ${tally('not evaluated')} not.`);
}
