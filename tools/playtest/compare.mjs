// One mission, two versions, one page: node scripts/playtest.mjs compare <mission> --before <revision|folder> [--after <revision|folder>] [--past order] [--players fighter]
// Both versions are flown by this harness with the same player and seed (and the same character's past, as each version gives it).
import {spawnSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {minutes,totals} from './activity.mjs';
import {buttonRuns} from './agency.mjs';
import {copyOf,root} from './revisions.mjs';
import {sideText} from './worth.mjs';
import {trustNote} from './trust.mjs';

const clean=text=>String(text??'').replaceAll('|','/').replace(/\s+/g,' ').trim(),time=seconds=>`${Math.floor(seconds/60)}:${String(Math.round(seconds%60)).padStart(2,'0')}`;
/** The verdict in one line each, from the two runs alone. */
export function changes(a,b){
  const rows=[],share=run=>new Map(totals(run.hands).map(row=>[row.what,row.seconds])),was=share(a),now=share(b);
  for(const what of new Set([...was.keys(),...now.keys()])){const x=was.get(what)??0,y=now.get(what)??0;if(Math.abs(x-y)>=20)rows.push(`${x?y?y>x?'More':'Less':'No longer':'New'}: ${what} (${time(x)} before, ${time(y)} now).`);}
  const kinds=run=>[...new Set(totals(run.hands).filter(row=>!['reads','rides','waits','flies to','watches'].includes(row.what)&&row.seconds>=15).map(row=>row.what))];
  rows.unshift(`Hands before: ${kinds(a).join(', ')||'nothing but flying and reading'}. Hands now: ${kinds(b).join(', ')||'nothing but flying and reading'}.`);
  return rows;
}
const longest=run=>Math.max(0,...buttonRuns(run).map(row=>row.length));
export function page(a,b,names){
  const line=(what,x,y)=>`| ${what} | ${clean(x)} | ${clean(y)} |`,both=(what,of)=>line(what,of(a),of(b)),quiet=run=>run.quiet.filter(([,length])=>length>=40).map(([at,length])=>`${Math.round(length)} s at ${time(at)}`).join(', ')||'none';
  const out=[`# ${b.title}: before and after`,'',`Flown by the same ${a.player} pilot, seed ${a.seed}${a.past?', with the past of “'+a.past+'”':''}. Before: ${names[0]} (version ${a.version}). Now: ${names[1]} (version ${b.version}).`,'','## In short','',...changes(a,b).map(row=>'- '+row),'',
    '| | Before | Now |','|---|---|---|',both('Ended',run=>`${run.status} (${run.done})`),both('Length',run=>time(run.seconds)),both('In flight',run=>time(run.hands.filter(row=>!['reads','waits'].includes(row.what)).reduce((sum,row)=>sum+row.seconds,0))),
    both('Longest ride through hyperspace',run=>time(Math.max(0,...run.hands.filter(row=>row.what==='rides').map(row=>row.seconds)))),both('Quiet stretches of 40 s or more',quiet),both('Most screens in a row with one button',longest),both('Shot down',run=>run.deaths),both('Under attack',run=>time(run.threatSeconds)),both('First enemy',run=>run.firstContact===null?'never':time(run.firstContact)),both('Steps',run=>run.steps.filter(step=>step.status==='active').length),'',
    '## Minute by minute: what the hands do','','| Minute | Before | Now |','|---|---|---|'];
  const [x,y]=[a,b].map(run=>minutes(run.hands,run.seconds));for(let i=0;i<Math.max(x.length,y.length);i++)out.push(line(i+1,x[i]?.does.join('; ')??'over',y[i]?.does.join('; ')??'over'));
  out.push('','## The questions, and what each side is worth','','“Nothing” means that the mission records no pay, standing, gear or memory for that side.');
  for(const [name,run] of [['Before',a],['Now',b]]){out.push('',`**${name}**`,'');if(!run.worth.length)out.push('- No question with more than one answer.');
    for(const fork of run.worth)out.push(`- ${clean(fork.title)}`,...fork.answers.map(side=>`  - ${clean(sideText(side))}${run.choices.some(choice=>choice.node===fork.node&&choice.id===side.id)?' (chosen here)':''}`));}
  out.push('','## The steps','','| | Before | Now |','|---|---|---|');
  const steps=run=>run.steps.filter(step=>step.status==='active').map((step,i,all)=>`${time(step.at)} ${step.title} (${step.objective}, ${time((all[i+1]?.at??run.seconds)-step.at)})`),[p,q]=[steps(a),steps(b)];
  for(let i=0;i<Math.max(p.length,q.length);i++)out.push(line(i+1,p[i]??'',q[i]??''));
  out.push('','## How far this can be trusted','',trustNote());
  return out.join('\n')+'\n';
}

if(process.argv[1]?.endsWith('compare.mjs')){
  const [mission,before,after,past,player,seed,out]=JSON.parse(process.argv[2]),scratch='/tmp/b5-compare';mkdirSync(scratch,{recursive:true});mkdirSync(out,{recursive:true});
  const fly=(source,name)=>{
    const cwd=source==='here'?root:copyOf(source,scratch),file=join(out,`${mission}.${name}.json`),save=join(out,`${mission}.${name}.gz`);
    const run=(tool,job)=>{const done=spawnSync(process.execPath,['tools/playtest/'+tool,JSON.stringify(job)],{cwd,stdio:['ignore','inherit','pipe'],encoding:'utf8'});if(done.status){console.error(done.stderr.slice(-800));process.exit(1);}};
    if(past)run('past-run.mjs',{past,to:mission,saveTo:save,story:join(out,`${mission}.${name}.story.json`)});
    run('mission-run.mjs',{mission,player,seed,out:file,...(past&&{past,save})});
    const result=JSON.parse(readFileSync(file,'utf8'));if(!result.steps){console.error(`${name}: ${result.status}. ${result.why??''}`);process.exit(1);}return result;
  };
  const a=fly(before,'before'),b=fly(after,'after'),file=join(out,mission+'.md');writeFileSync(file,page(a,b,[before,after].map(source=>source==='here'?'this folder':source.split('/').at(-1))));console.log('Wrote '+file);
  if(existsSync(file))process.exit(0);
}
