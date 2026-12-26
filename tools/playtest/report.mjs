// The report of one run: node tools/playtest/report.mjs <folder>. One page, worst first, every finding with its chances and a replay.
import {existsSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join,relative} from 'node:path';
import {labelsOf} from './version.mjs';
import {trustNote} from './trust.mjs';

const folder=process.argv[2],read=file=>JSON.parse(readFileSync(join(folder,file),'utf8'));
const files=readdirSync(folder).filter(file=>file.endsWith('.json')&&file!=='last.json');
const shape=text=>text.replace(/“[^”]*”/g,'“”').replace(/[\d.,:]+/g,'#').slice(0,90);
const checks=new Map(),groups=new Map(),sessions=[];
const chance=(id,title,count,found)=>{const row=checks.get(id)??{title,chances:0,findings:0};row.chances+=count;row.findings+=found;checks.set(id,row);};
const add=(finding,where,replay)=>{
  const key=finding.check+'|'+(where==='content'?'':finding.check==='step-clear'?finding.saw:shape(finding.saw)),row=groups.get(key)??{...finding,times:0,where:new Set(),replay};
  if(where==='content')(row.cases??=[]).push(finding.saw);
  row.times+=finding.times??1;row.where.add(where);groups.set(key,row);
};
for(const file of files){
  const result=read(file);
  if(result.kind==='content'){for(const row of result.checks)chance(row.id,row.title,row.chances,row.findings.length);for(const finding of result.findings)add(finding,'content',null);}
  else if(result.kind==='ports'){chance('offer-holds','A button that can be pressed does what it says',result.tally.buttons,result.tally.refused);for(const finding of result.findings)add(finding,'ports',`node scripts/playtest.mjs ports ${finding.ports[0]??''}`);}
  else if(result.checks){
    sessions.push({file,...result});
    for(const row of result.checks){chance(row.id,row.title,row.chances,row.findings.length);for(const finding of row.findings)add(finding,`${result.player} ${result.seed}`,`node scripts/playtest.mjs replay ${relative(process.cwd(),join(folder,file))} --at ${finding.at}`);}
    if(result.stopped)add({check:'no-errors',saw:'The session stopped: '+result.stopped},`${result.player} ${result.seed}`,null);
  }
}
const labels=labelsOf(sessions);
if(labels.length>1||labels[0]?.label==='no label'){console.error('These sessions cannot make one report: '+labels.map(row=>row.runs+' of '+row.label).join(', ')+'.');process.exit(1);}
const weight={'no-errors':0,'mark-stays':1,'offer-holds':1,'clocks-true':1,'step-clear':2,'way-back':2,'battle-seen':2,'plain-words':3,'clock-words':3,'promise-kept':4,'choice-differs':4,'flag-read':5};
const known=existsSync(new URL('./known-gaps.json',import.meta.url))?JSON.parse(readFileSync(new URL('./known-gaps.json',import.meta.url),'utf8')):[];
const rows=[...groups.values()].sort((a,b)=>(weight[a.check]??3)-(weight[b.check]??3)||b.times-a.times);
const open=rows.filter(row=>!known.some(gap=>gap.check===row.check&&row.saw.includes(gap.saw))),keys=open.map(row=>row.check+'|'+row.saw);
const before=existsSync(join(folder,'last.json'))?read('last.json'):null;
const lines=['# Playtest report','',...(labels[0]?['Version '+labels[0].label+' (game revision, then the harness).','']:[]),`${sessions.length} sessions, ${Math.round(sessions.reduce((sum,row)=>sum+row.seconds,0)/60)} minutes of play. ${open.length} different findings${open.length>20?', the first 20 below':''}. ${rows.length-open.length} known gaps hidden.`,'',
  '## Findings',''];
open.slice(0,20).forEach((row,index)=>{
  lines.push(`${index+1}. **${row.check}**${before&&!before.includes(keys[index])?' (new)':''}: ${row.saw}`,`   Seen ${row.times} times in: ${[...row.where].join(', ')}.${row.trail?' Steps: '+row.trail.join(' > ')+'.':''}${row.replay?` Again: \`${row.replay}\``:''}`);
  if(row.cases?.length>1)lines.push(...row.cases.slice(1).map(text=>'   - '+text));
  if(row.before?.length)lines.push('   Last changes on the screen:',...row.before.map(change=>`   - ${change.at.toFixed(1)} s, ${change.area}: ${change.now?`“${change.now.slice(0,130)}”`:'went away'}`));
});
if(before)lines.push('',`Gone since the last run: ${before.filter(key=>!keys.includes(key)).length}.`);
lines.push('','## Checks','','| Check | Chances | Findings |','|---|---|---|',...[...checks].filter(([,row])=>row.chances).map(([id,row])=>`| ${id}: ${row.title} | ${row.chances} | ${row.findings} |`));
const idle=[...checks].filter(([,row])=>!row.chances);
lines.push('',idle.length?'**Not evaluated** (no chance came up, so this is not a pass): '+idle.map(([id])=>id).join(', ')+'.':'Every check had at least one chance.');
if(sessions.length){
  const fields=['hours','flyingShare','docks','systems','deaths','hunters','helpCallsPerHour','repeatedStories','battlesMarkedPerHour','battlesReached','capitalBattlesReached','quietSpells','quietMedian','quietLongest'];
  lines.push('','## Sessions','','Numbers describe. They judge nothing: compare two builds with them. '+trustNote(),'','| |'+sessions.map(row=>` ${row.player}${row.chapter?' ch'+row.chapter:''} ${row.seed} |`).join(''),'|---|'+sessions.map(()=>'---|').join(''),
    ...fields.map(field=>`| ${field} |`+sessions.map(row=>` ${row.numbers?.[field]??''} |`).join('')),
    '| standing |'+sessions.map(row=>` ${Object.entries(row.numbers?.standing??{}).filter(([,value])=>value).map(([faction,value])=>faction+' '+value).join(', ')||'none'} |`).join(''),
    '| pace |'+sessions.map(row=>` ${row.pace}x |`).join(''));
}
writeFileSync(join(folder,'report.md'),lines.join('\n')+'\n');
writeFileSync(join(folder,'last.json'),JSON.stringify(keys));
console.log(`\n${open.length} findings. Not evaluated: ${idle.map(([id])=>id).join(', ')||'none'}. Report: ${relative(process.cwd(),join(folder,'report.md'))}`);
