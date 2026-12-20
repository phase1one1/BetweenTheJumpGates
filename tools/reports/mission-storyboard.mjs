#!/usr/bin/env node
// Mission storyboard: turns a mission into text a designer (or a language model) can reason about without flying it.
//
//   node tools/reports/mission-storyboard.mjs <missionId...|id,id> | --chapter <n> | --all [--out .tmp/storyboards] [--quick] [--strict] [--max-paths 8] [--variants 5] [--human-seeds 2] [--hull <loadoutId>|starter]
//
// Writes <out>/<missionId>.md for each mission, <out>/index.md (one PASS / WARN / FAIL line per mission, a section per chapter with
// --all) and <out>/threads.md (the static story-threads pass over every authored mission). --all plays every authored mission of
// chapters 1 to 3. Format and schema: docs/plans/mission-storyboard.md. Read-only: it builds a throwaway world in memory, never starts a
// host and never reads a save. The packages are installed for Linux, so on Windows the script re-runs itself under the repo's pinned
// Linux Node through wsl.exe, the way scripts/test.mjs does. Nothing else needs to be set up.
import {spawnSync} from 'node:child_process';
import {existsSync,mkdirSync,readdirSync,writeFileSync} from 'node:fs';
import {join,resolve,dirname,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..','..');
const args=process.argv.slice(2);

if(process.platform==='win32'&&!args.includes('--windows')){
  const toolchain=join(root,'.toolchain'),nodeDir=existsSync(toolchain)?readdirSync(toolchain).find(name=>/^node-v24.*-linux-x64$/.test(name)):null;
  if(!nodeDir){console.error('No .toolchain/node-v24*-linux-x64 found; run scripts/worktree-setup.mjs first.');process.exit(2);}
  const wslRoot='/mnt/'+root[0].toLowerCase()+root.slice(2).replaceAll('\\','/');
  const result=spawnSync('wsl.exe',['--cd',wslRoot,'-e','.toolchain/'+nodeDir+'/bin/node','tools/reports/mission-storyboard.mjs',...args],{stdio:'inherit',env:{...process.env,MSYS_NO_PATHCONV:'1',MSYS2_ARG_CONV_EXCL:'*'}});
  process.exit(result.status??1);
}

const ALL_CHAPTERS=['1','2','3','4','5'];
// The ship the bots fly per chapter (storyboard/pilots.mjs chapterFit): chapters 1 to 3 the chapter's first realistic ship
// (mission-combat-flight.mjs chapterShips), chapters 4 and 5 white-star-ranger at combat rank 3 (owner 2026-12-05). --hull <loadoutId>
// overrides it for every mission; --hull starter flies the starter Meridian.
const USAGE='usage: node tools/reports/mission-storyboard.mjs <missionId...|id,id> | --chapter <n> | --all [--out .tmp/storyboards] [--quick] [--strict] [--max-paths 8] [--variants <n seed replays of a failing fight, default 5, 0 = off>] [--human-seeds <n human-model seeds per start, default 2, 0 = off; --quick sets 0>] [--budget <seconds per mission, default 60 for --chapter/--all>] [--hull <loadoutId>|starter, default per chapter]';
const flag=name=>args.includes('--'+name);
const value=name=>{const index=args.indexOf('--'+name);return index>=0?args[index+1]:null;};
const optionValues=new Set(['--chapter','--out','--max-paths','--budget','--variants','--hull','--human-seeds'].map(name=>args.indexOf(name)).filter(index=>index>=0).map(index=>index+1));
// Ids may be given space-separated or comma-separated (ranger-quiet-cargo,ranger-long-watch).
const ids=args.filter((arg,index)=>!arg.startsWith('--')&&!optionValues.has(index)).flatMap(arg=>arg.split(',')).map(id=>id.trim()).filter(Boolean);
const chapter=value('chapter'),all=flag('all');
if(!ids.length&&!chapter&&!all){console.error(USAGE);process.exit(2);}

const {definitions}=await import('../../packages/sim/mission-autoplay-support.mjs');
const {missionDefinitions:authored}=await import('../../content/missions/index.mjs');
const {runMission}=await import('./storyboard/analysis.mjs');
const {renderStoryboard,renderIndex}=await import('./storyboard/render.mjs');
const {readCard,cardSummary,legacyMissionIds,isStrict}=await import('./storyboard/card.mjs');
const {analyseThreads,renderThreads,readThreadCards,sourceText}=await import('./storyboard/threads.mjs');
const {chapterFit}=await import('./storyboard/pilots.mjs');
const {escalation}=await import('./storyboard/arcs.mjs');
const {threadsFlagRead}=await import('./storyboard/forks.mjs');
const envelope=(await import('../../content/consequences/envelope.json',{with:{type:'json'}})).default;

const wanted=all?authored.filter(definition=>ALL_CHAPTERS.includes(String(definition.chapter)))
  :chapter?definitions.filter(definition=>String(definition.chapter)===String(chapter))
  :ids.map(id=>definitions.find(definition=>definition.id===id)??(console.error('unknown mission '+id),process.exit(2)));
if(!wanted.length){console.error('no missions found');process.exit(2);}
const outDir=isAbsolute(value('out')??'')?value('out'):join(root,value('out')??'.tmp/storyboards');
mkdirSync(outDir,{recursive:true});

// Story threads: a static pass over every authored mission, written first (it takes a second and needs no runs).
const threadCards=readThreadCards(root,authored);
const threads=analyseThreads(authored,threadCards,{source:sourceText(root),engineFlags:envelope.flags??[]});
const flagRead=threadsFlagRead(threads);
const legacy=legacyMissionIds(),strictAll=flag('strict');
const humanSeeds=flag('quick')?0:value('human-seeds')===null?2:Math.max(0,Number(value('human-seeds'))||0);
const started=Date.now(),entries=[],secretsFound=new Map(),played=[];
// Every mission is played first; escalation across an arc compares missions of this invocation, so rendering waits for all of them.
for(const definition of wanted){
  const card=readCard(root,definition),variants=value('variants')===null?5:Math.max(0,Number(value('variants'))||0);
  const fit=value('hull')?(value('hull')==='starter'?{loadout:null,rank:0}:{loadout:value('hull'),rank:3}):chapterFit(definition.chapter);
  const summary=runMission(definition,{definitions,variants,...fit,humanSeeds,card:card?.block??null,quick:flag('quick'),maxPaths:Number(value('max-paths'))||8,wallBudgetMs:(Number(value('budget'))||(chapter||all?60:Infinity))*1000,log:text=>console.log('  '+text)});
  played.push({definition,card,summary});
  console.log('played '+definition.id+' '+Math.round(summary.wallMs/1000)+' s');
}
const arcs=escalation(played.map(row=>row.summary));
for(const {definition,card,summary} of played){
  const strict=isStrict(definition.id,{strict:strictAll,legacy});
  const rendered=renderStoryboard(summary,card,{strict,escalation:arcs.get(definition.id)??null,flagRead});
  writeFileSync(join(outDir,definition.id+'.md'),rendered.markdown);
  const secret=card?.threads?.secret?.flag;
  if(secret)secretsFound.set(secret,[...(secretsFound.get(secret)??[]),...[...(summary.flagsSet.get(secret)??[])].map(id=>definition.id+' '+id)]);
  entries.push({id:definition.id,chapter:definition.chapter??null,status:rendered.status,strict,reasons:rendered.reasons,paths:summary.paths.length,skipped:summary.skipped.length,card:cardSummary(rendered.cardRows),wallMs:summary.wallMs});
  console.log(rendered.status+(strict?' (strict) ':' ')+definition.id+' '+Math.round(summary.wallMs/1000)+' s, '+Math.round(rendered.markdown.length/1000)+' KB');
}
const threadsOut=renderThreads(threads,{secretsFound});
writeFileSync(join(outDir,'threads.md'),threadsOut.markdown);
writeFileSync(join(outDir,'index.md'),renderIndex(entries,{chapter:all?null:chapter,wallMs:Date.now()-started,threads:{status:threadsOut.status,counts:threads.counts}}));
console.log('threads.md: '+threadsOut.status+' ('+threads.counts.fail+' payoff(s) with no setup, '+threads.counts.warn+' setup(s) never paid off)');
console.log('wrote '+entries.length+' storyboard(s), index.md and threads.md to '+outDir);
