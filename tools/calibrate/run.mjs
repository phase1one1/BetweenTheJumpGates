#!/usr/bin/env node
// How well do the test pilots foretell what people lived through? See docs/plans/harness-loop-20261226.md, part 1.
//   node tools/calibrate/run.mjs freeze [--minutes 9]       once: finds the game of each flight, tries it, writes split.json
//   node tools/calibrate/run.mjs fly [--part work|held] [--minutes 9] [--jobs 3] [--seeds 1,2,3]    flies them again; the same command goes on where it stopped
//   node tools/calibrate/run.mjs report [--held] [--seeds 1,2]   docs/reviews/harness-calibration-20261226.md; --held only once, at the end
import {spawnSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {linuxNode,wslPath} from '../validation/lib/host.mjs';

const root=resolve(fileURLToPath(new URL('../..',import.meta.url))),args=process.argv.slice(2),mode=args[0];
if(process.platform==='win32'){ // the packages are installed for Linux, as in scripts/playtest.mjs
  process.exit(spawnSync('wsl.exe',['--cd',wslPath(root),'-e',linuxNode(),'tools/calibrate/run.mjs',...args],{stdio:'inherit'}).status??1);
}
const option=(name,other)=>args.includes('--'+name)?args[args.indexOf('--'+name)+1]:other,until=Date.now()+Number(option('minutes','9'))*60e3,jobs=Number(option('jobs','3'));
const {frozen,hold,FILE,SALT}=await import('./split.mjs');
if(mode==='freeze'){
  if(frozen()){console.log('split.json is there already; it is not made again.');process.exit(1);}
  const {readLog,isStory,fightsOf,reject,answersOf,fromStart,keyOf}=await import('./log.mjs'),{history,findRevision,lastBefore,definitionsAt}=await import('./versions.mjs'),{flyOne,flyAll,results,stop}=await import('./fly.mjs');
  for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{stop();process.exit(130);});
  const all=readLog(),commits=history(),flights=[];
  for(const row of all.filter(isStory)){
    const {ship,from}=fightsOf(row,all),flight={key:keyOf(row),mission:row.missionId,version:row.version,time:row.time,seat:row.seats?.[0]??null,ship,shipFrom:from,why:reject(row,ship)};flights.push(flight);
    if(flight.why)continue;
    const found=await findRevision({mission:row.missionId,version:row.version,time:row.time},commits);
    if(found.why){flight.why=found.why;continue;}
    // The whole game goes on changing while the missions stand still: the newest commit before the flight, if the mission is still that one.
    const last=lastBefore(row.time),same=!found.note&&(await definitionsAt(last))?.get(row.missionId)?.version===row.version;
    flight.revision=same?last:found.hash;if(found.note)flight.note=found.note;
    const definition=(await definitionsAt(flight.revision)).get(row.missionId);
    flight.route=answersOf(row.nodes,definition);
    if(!fromStart(row.nodes,definition))flight.begins=row.nodes[0].nodeId; // the log began in the middle: the host was started again
  }
  // Does today's harness start in that game? Only the crash is looked at.
  const tried=join(results,'tried'),todo=flights.filter(row=>!row.why);mkdirSync(tried,{recursive:true});
  const left=await flyAll(todo.filter(row=>!existsSync(join(tried,row.key,'run.json'))),jobs,until,async row=>{const end=await flyOne(row,1,{folder:join(tried,row.key),minutes:.05,wallSeconds:240});console.log(row.key,row.revision,end.crashed??end.error??'starts');});
  if(left){console.log(left+' not tried yet; the same command goes on.');process.exit(2);}
  for(const row of todo){const run=JSON.parse(readFileSync(join(tried,row.key,'run.json'),'utf8'));if(run.crashed||run.stopped)row.why='today’s harness does not start in that game: '+String(run.crashed??run.stopped).replace(/file:\S*\//g,'').slice(0,160);}
  if(args.includes('--look')){for(const row of flights)console.log(row.key,'v'+row.version,row.revision??'-',row.note??'',row.begins?'begins '+row.begins:'',row.shipFrom??'',row.why??'usable',(row.route??[]).length+' answers');process.exit(0);}
  const held=hold(flights.filter(row=>!row.why));
  writeFileSync(FILE,JSON.stringify({about:'Frozen by run.mjs freeze before any pilot flew. The rules are in split.mjs and log.mjs.',salt:SALT,held,flights:flights.map(row=>({...row,part:row.why?null:held.includes(row.mission)?'held':'work'}))},null,1)+'\n');
  console.log(`${flights.length} flights, ${flights.filter(row=>!row.why).length} usable, held out: ${held.join(', ')}`);process.exit(0);
}
if(mode==='fly'){
  const {flyOne,folderOf,flyAll,stop}=await import('./fly.mjs'),part=option('part','work'),seeds=option('seeds','1,2,3').split(',').map(Number);
  for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{stop();process.exit(130);});
  const rows=seeds.flatMap(seed=>frozen().flights.filter(row=>row.part===part).map(row=>[row,seed])).filter(([row,seed])=>!existsSync(join(folderOf(row,seed),'run.json')));
  const left=await flyAll(rows,jobs,until,async([row,seed])=>{const end=await flyOne(row,seed);console.log(row.key,'seed',seed,end.crashed?'CRASHED '+end.crashed.slice(0,120):end.stopped?'stopped':`flown, ${end.wall} s to run`);});
  console.log(left?`${left} flights of the ${part} part not flown yet; the same command goes on.`:`The ${part} part is flown.`);process.exit(left?2:0);
}
if(mode==='report'){
  const {report}=await import('./report.mjs');await report({held:args.includes('--held'),seeds:option('seeds','1,2').split(',').map(Number)});process.exit(0);
}
console.error('freeze, fly or report: see the top of tools/calibrate/run.mjs');process.exit(2);
