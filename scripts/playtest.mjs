#!/usr/bin/env node
// The playtest: players at the real client on the real server room, with checks on every look.
//   node scripts/playtest.mjs quick                      content rules, port situations, a newcomer and a wanderer (half an hour each)
//   node scripts/playtest.mjs session --players a,b --seeds 1,2 --minutes 30 [--chapters 1,2,3,4: with that chapter's ship and year]
//   node scripts/playtest.mjs missions [id,id|authored|contracts|escorts|all] --players newcomer,fighter --routes main|all|mixed|rest|forks|payoffs --minutes 40
//                                                   whole missions, from the berth to the result screen; one result file for each run
//                                                   (mixed: each player takes another route; rest: the answers no finished run has taken yet;
//                                                   forks: every answer from the same start; payoffs: later missions after each earlier answer)
//                                                   Results go to .tmp/playtest/missions/<game revision>-<hash of the harness>
//   node scripts/playtest.mjs sweep --jobs 2             the whole clean set, every mission once before any twice, then the pages; the same
//                                                   command goes on where it stopped (--plan: only the count and the time; --hours N: stops then)
//   node scripts/playtest.mjs campaign [--characters order,ambition,mixed] [--from ch4-endgame] [--to ch5-fall] [--fly all|story|id,id]
//                                                   one pilot through the campaign in story order, with one save: account, answers, ship and
//                                                   standing go on from mission to mission. What comes before --from is walked in seconds.
//   node scripts/playtest.mjs check <id,id>              a new or rebuilt mission, in minutes: flown once by each character with the past it would
//                                                   have, then by a pilot who does nothing and by one who never fires; then the findings
//   node scripts/playtest.mjs payoffs [--walks 40]       what every answer promised and what came of it, from the campaigns flown and from
//                                                   whole campaigns walked with random answers
//   node scripts/playtest.mjs compare <mission> --before <revision|folder> [--after <revision|folder>] [--past order] [--players fighter]
//                                                   one mission before and after a change, flown by the same pilot: one page
//   node scripts/playtest.mjs changes --before <revision|folder> [--after <revision|folder>] [--missions touched|all|id,id] [--hours N] [--walk]
//                                                   what a change broke: prints only what differs, and ends with an error if something was lost
//   node scripts/playtest.mjs agency [results]           did the missions need the player, and did they tell the truth about what happened
//   node scripts/playtest.mjs pages [results] [pages]    the evidence pages of those runs. Refuses results of more than one version
//   node scripts/playtest.mjs replay <result.json> [--at seconds]   plays a finding again and prints the screens around it
//   node scripts/playtest.mjs ports [port,port]       only the port situations, printed
//   node scripts/playtest.mjs prove [case,case]       the defects the owner found, on the revisions that had them and on this one
//   node scripts/playtest.mjs report [folder]            rebuilds the report of a run
// Options: --jobs N (default 1; the owner plays on this PC, so never above 2), --out <folder> (default .tmp/playtest/latest).
// Ctrl+C stops it at once. What finished is kept, and the same command with --resume goes on from there.
import {spawn,spawnSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {harnessHash} from '../tools/playtest/version.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const args=process.argv.slice(2),mode=args[0]??'quick';
if(process.platform==='win32'){ // the packages are installed for Linux, as in scripts/test.mjs
  const wsl=path=>'/mnt/'+path[0].toLowerCase()+path.slice(2).replaceAll('\\','/');
  const git=(...words)=>spawnSync('git',words,{cwd:root,encoding:'utf8'}).stdout.trim();
  // The game as it stands: a revision with edits in the game is not that revision.
  const revision=git('rev-parse','--short=8','HEAD')+(git('status','--porcelain','--untracked-files=no','--','apps','packages','content')?'dirty':'');
  const run=spawnSync('wsl.exe',['--cd',wsl(root),'-e',wsl(root)+'/.toolchain/node-v24.14.0-linux-x64/bin/node','scripts/playtest.mjs',...[...args,'--revision',revision].map(arg=>/^[A-Za-z]:[\\/]/.test(arg)?wsl(arg):arg.replaceAll('\\','/'))],{stdio:'inherit'});
  process.exit(run.status??1);
}
const option=(name,fallback)=>{const at=args.indexOf('--'+name);return at<0?fallback:args[at+1];};
const jobs=Math.min(2,Math.max(1,+option('jobs',1))),out=resolve(root,option('out','.tmp/playtest/latest')),resume=args.includes('--resume');
const label=option('revision','local')+'-'+harnessHash(),results=join(root,'.tmp/playtest/missions',label),ends=option('hours')?Date.now()+option('hours')*3600e3:Infinity,late=()=>Date.now()>ends;
const children=new Set();
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{for(const child of children)child.kill('SIGKILL');process.exit(130);});
function node(file,...rest){return new Promise(done=>{const child=spawn(process.execPath,[file,...rest],{cwd:root,stdio:'inherit'});children.add(child);child.on('exit',code=>{children.delete(child);done(code??1);});});}
async function pool(rows){let failed=0;const next=async()=>{for(let row;!late()&&(row=rows.shift());){const code=await node(...row);if(code===3){console.error('Stopped: the harness was edited.');process.exit(3);}if(code)failed++;}};await Promise.all(Array.from({length:jobs},next));return failed;}
const sameLabel=file=>JSON.parse(readFileSync(file,'utf8')).label===label;
const sessions=(players,seeds,minutes,chapters=[0],folder=null)=>seeds.flatMap(seed=>players.flatMap(player=>chapters.map(chapter=>({player,seed:+seed,chapter:+chapter||undefined,seconds:minutes*60,label,out:join(folder??out,`session-${player}${+chapter?'-ch'+chapter:''}-${seed}.json`)}))))
  .filter(job=>!((resume||folder)&&existsSync(job.out)&&sameLabel(job.out))).map(job=>['tools/playtest/run-session.mjs',JSON.stringify(job)]);

if(mode==='replay'){
  const file=resolve(root,args[1]),whole=!!JSON.parse(readFileSync(file,'utf8')).mission;
  process.exit(await node(`tools/playtest/${whole?'mission-run':'run-session'}.mjs`,JSON.stringify({replay:file,at:+option('at',0)||undefined})));
}
if(mode==='prove')process.exit(await node('tools/playtest/prove.mjs',...args.slice(1,2)));
if(mode==='ports')process.exit(await node('tools/playtest/port-situations.mjs','-',...args.slice(1,2)));
if(mode==='pages')process.exit(await node('tools/playtest/mission-pages.mjs',...(from=>[from,resolve(root,args[2]&&!args[2].startsWith('--')?args[2]:join(from,'pages'))])(args[1]&&!args[1].startsWith('--')?resolve(root,args[1]):results)));
const story=option('out')?out:join(root,'.tmp/playtest/campaign',label);
if(mode==='campaign'){
  console.log(`Version ${label}, results in ${story}, ${jobs} at a time.`);
  const failed=await pool(option('characters','order,ambition,mixed').split(',').map(character=>['tools/playtest/campaign.mjs',JSON.stringify({character,label,folder:story,from:option('from'),to:option('to'),fly:option('fly','all'),player:option('players','fighter'),hours:option('hours')?+option('hours'):undefined})]));
  process.exit(failed?1:0);
}
if(mode==='check'){
  const folder=join(option('out')?out:join(root,'.tmp/playtest/check'),label);mkdirSync(folder,{recursive:true});
  for(const mission of args[1].split(',')){
    const seed=+option('seeds',1),of=(character,player)=>({mission,past:character,player,seed,label,name:character,save:join(folder,mission+'.'+character+'.gz'),out:join(folder,[mission,character,player,'s'+seed,'json'].join('.'))}),flights=[];
    for(const character of option('characters','order,ambition,mixed').split(',')){
      const job=of(character,'fighter');if(!existsSync(job.save)&&await node('tools/playtest/past-run.mjs',JSON.stringify({past:character,to:mission,saveTo:job.save,story:job.save.replace('.gz','.story'),label})))continue;
      flights.push(job,...(flights.length?[]:[of(character,'idle'),of(character,'follower')]));
    }
    await pool(flights.filter(job=>!existsSync(job.out)).map(job=>['tools/playtest/mission-run.mjs',JSON.stringify(job)]));
  }
  process.exit(await node('tools/playtest/agency-report.mjs',folder));
}
if(mode==='payoffs'){
  mkdirSync(story,{recursive:true});const walks=join(story,'walks.json');if(!existsSync(walks))await node('tools/playtest/payoff-walk.mjs',walks,option('walks','40'));
  process.exit(await node('tools/playtest/payoff-report.mjs',story,resolve(root,option('report',join(story,'payoff-report.md')))));
}
if(mode==='changes')process.exit(await node('tools/playtest/changes.mjs',JSON.stringify({before:option('before'),after:option('after','here'),missions:option('missions','touched'),hours:+option('hours',24),walk:process.argv.includes('--walk'),folder:join(root,'.tmp/playtest/changes')})));
if(mode==='compare')process.exit(await node('tools/playtest/compare.mjs',JSON.stringify([args[1],option('before'),option('after','here'),option('past'),option('players','fighter'),+option('seeds',1),option('out')?out:join(root,'.tmp/playtest/compare')])));
if(mode==='agency')process.exit(await node('tools/playtest/agency-report.mjs',args[1]&&!args[1].startsWith('--')?resolve(root,args[1]):results));
if(mode==='missions'||mode==='sweep'){
  const {SWEEP,secondsPerRun,stageRuns}=await import('../tools/playtest/plan.mjs'),list=(name,fallback)=>option(name,fallback).split(','),all=mode==='sweep';
  const at={folder:option('out')?out:results,label},stages=all?SWEEP:[{wanted:args[1]&&!args[1].startsWith('--')?args[1]:'authored',players:list('players','newcomer'),routes:option('routes','main'),seeds:list('seeds','1'),minutes:+option('minutes',40)}];
  // The plan first: how many runs, how long. A finished run is one file, so stopping loses only the runs in progress.
  const each=secondsPerRun(at.folder),sessionRuns=all?sessions(['battler','newcomer'],[1],60,[1,2,3,4],join(at.folder,'sessions')):[];let total=0;
  console.log(`Version ${label}, results in ${at.folder}, ${jobs} at a time.`);
  for(const stage of stages){
    // What the forks stage does not reach is not known before it has run; a finished run of it leaves nothing for this one.
    const {todo,done}=stageRuns(stage,at),open=all&&stage.routes==='rest';if(!open)total+=todo.length;
    console.log(`  ${stage.wanted}, ${stage.players.join(' and ')}, ${stage.routes??'main'}${stage.seeds?' seed '+stage.seeds:''}: ${open?'the answers no run before it took to an end':todo.length+' runs to do, '+done+' done'}`);
  }
  if(all)console.log(`  sessions of an hour: ${sessionRuns.length} to do`);
  console.log(`Planned: ${total} runs of about ${Math.round(each)} s${all?' and '+sessionRuns.length+' sessions of about 5 minutes':''}: about ${Math.max(.1,Math.round((total*each+sessionRuns.length*300)/jobs/360)/10)} hours.`);
  if(args.includes('--plan'))process.exit(0);
  let failed=0;for(const stage of stages)failed+=await pool(stageRuns(stage,at).todo.map(job=>['tools/playtest/mission-run.mjs',JSON.stringify(job)]));
  if(all){
    const extra=join(at.folder,'sessions');mkdirSync(extra,{recursive:true});failed+=await pool(sessionRuns);
    if(!late()){await pool([['tools/playtest/content-rules.mjs',join(extra,'content.json')],['tools/playtest/port-situations.mjs',join(extra,'ports.json')]]);await node('tools/playtest/report.mjs',extra);}
    await node('tools/playtest/mission-pages.mjs',at.folder,join(at.folder,'pages'));
    console.log(late()?'Stopped at the time given. The same command goes on from here.':'The sweep is complete.');
  }
  process.exit(failed?1:0);
}
if(!['quick','session','report'].includes(mode)){console.error('Unknown mode '+mode+'. See the top of scripts/playtest.mjs.');process.exit(2);}
if(mode!=='report'){
  mkdirSync(out,{recursive:true}); // keeps last.json, which the report compares with
  if(!resume)for(const file of readdirSync(out))if(file!=='last.json')rmSync(join(out,file),{recursive:true});
  const work=[];
  // Both of these run every time, whatever changed.
  if(mode==='quick')work.push(['tools/playtest/content-rules.mjs',join(out,'content.json')],['tools/playtest/port-situations.mjs',join(out,'ports.json')]);
  work.push(...(mode==='quick'?sessions(['newcomer','wanderer'],[1],30):sessions(option('players','newcomer,wanderer').split(','),option('seeds','1').split(','),+option('minutes',30),option('chapters','0').split(','))));
  await pool(work);
}
process.exit(await node('tools/playtest/report.mjs',mode==='report'&&args[1]?resolve(root,args[1]):out));
