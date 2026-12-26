// How long a person took over each step of a mission, next to the mission player on the same mission version, in the same ship, with the same answers.
//   node tools/playtest/parity/steps.mjs <playtest log> <git revision that was played> [--seeds 1,2,3] [--missions id,id] [--part fit|held] [--ships 3] [--report]
// Both sides are written by the game's own tracker (packages/sim/mission-experience.mjs), so a step, a quiet stretch and a stall mean the same.
// It says nothing about how hard a mission is. --report only reads what was flown before. A mission flown many times is flown in the ships the
// person used most (--ships, 1 without it), and its times are compared with the person's run of middle length.
import {spawnSync} from 'node:child_process';
import {existsSync,mkdirSync,readdirSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {copyOf,root} from '../revisions.mjs';
import {harnessHash} from '../version.mjs';
import {partOf,sessionsOf} from './split.mjs';

const lines=file=>existsSync(file)?readFileSync(file,'utf8').split('\n').flatMap(line=>{try{return [JSON.parse(line)];}catch{return [];}}):[];
/** The answers that lead along these steps, as the buttons name them. */
export function answers(nodes,definition){
  return nodes.flatMap((node,i)=>{const choice=definition.nodes[node.nodeId]?.choices?.find(row=>row.next===nodes[i+1]?.nodeId);return choice?[choice.label]:[];});
}
/** [{nodeId,docked,person,pilot:[…],quiet:{person,pilot},stalled:{person,pilot}}] for the steps either side came through; a step twice is summed. */
export function beside(person,flown,definition){
  const sum=(run,id,key)=>{const rows=run.nodes.filter(node=>node.nodeId===id);return rows.length?rows.reduce((all,row)=>all+(row[key]??0),0):null;};
  const ids=[...new Set([person,...flown].flatMap(run=>run.nodes.map(node=>node.nodeId)))],both=(id,key)=>({person:sum(person,id,key),pilot:flown.map(run=>sum(run,id,key))});
  return ids.map(nodeId=>({nodeId,objective:definition.nodes[nodeId]?.objective?.type??null,...both(nodeId,'seconds'),quiet:both(nodeId,'deadAirSeconds'),stalled:both(nodeId,'stalledSeconds')}));
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
  const [log,revision,...rest]=process.argv.slice(2),option=(name,other)=>rest.includes(name)?rest[rest.indexOf(name)+1]:other;
  const all=lines(log),seeds=option('--seeds','1').split(',').map(Number),only=option('--missions','')?.split(',').filter(Boolean);
  const at=copyOf(revision,'/tmp/b5-steps/'+harnessHash()),{missionDefinitions}=await import(at+'/content/missions/index.mjs'),out=`${root}/.tmp/playtest/parity/steps-${harnessHash()}-${revision}`;
  const part=option('--part'),of=sessionsOf(all.map(row=>row.time).filter(Boolean)),most=Number(option('--ships',1));
  const runs=Map.groupBy(all.filter(row=>row.missionId&&(!only.length||only.includes(row.missionId))&&(!part||partOf(of.get(row.time),row.time,row.missionId)===part)),row=>row.missionId+' v'+row.version);
  for(const list of runs.values()){
    const person=list.toSorted((a,b)=>a.totalSeconds-b.totalSeconds)[list.length>>1];
    const definition=missionDefinitions.find(row=>row.id===person.missionId);
    if(definition?.version!==person.version){console.log(`\n${person.missionId}: flown as v${person.version}, v${definition?.version??'none'} in ${revision}; left out`);continue;}
    const before=all.filter(row=>row.kind==='combat'&&row.ship&&row.time<=person.time),here=all.filter(row=>row.kind==='combat'&&row.ship&&row.mission?.id===person.missionId&&row.mission.version===person.version&&(!part||partOf(of.get(row.time),row.time,row.mission.id)===part));
    const ships=most>1&&here.length?[...Map.groupBy(here,row=>row.ship)].sort((a,b)=>b[1].length-a[1].length).slice(0,most).map(([ship])=>ship):[before.at(-1)?.ship],flown=[];
    for(const [n,ship] of ships.entries())for(const seed of seeds){
      const dir=`${out}/${person.missionId}${n?'-ship'+n:''}-${seed}`;
      if(!existsSync(dir)&&!rest.includes('--report')){
        mkdirSync(dir,{recursive:true});
        spawnSync(process.execPath,[at+'/tools/playtest/mission-run.mjs',JSON.stringify({mission:person.missionId,player:'fighter',seed,route:answers(person.nodes,definition),ship,out:dir+'/run.json'})],{cwd:at,stdio:'inherit',env:{...process.env,B5_ROOM_LOG:dir+'/log'}});
      }
      const run=existsSync(dir+'/log')&&readdirSync(dir+'/log').flatMap(name=>lines(`${dir}/log/${name}`)).findLast(row=>row.missionId===person.missionId);
      if(run)flown.push(run);else console.log(`${person.missionId}, seed ${seed}: the pilot did not come to an end`);
    }
    if(!flown.length)continue;
    console.log(`\n${person.missionId} v${person.version}: person ${Math.round(person.totalSeconds)} s${list.length>1?` (the middle one of ${list.length} runs)`:''}, pilot ${flown.map(run=>Math.round(run.totalSeconds)).join(', ')} s\n  step | work | seconds | without news | stalled   (person / pilot by seed)`);
    const show=row=>`${row.person===null?'-':Math.round(row.person)} / ${row.pilot.map(value=>value===null?'-':Math.round(value)).join(' ')}`;
    for(const row of beside(person,flown,definition))console.log(`  ${row.nodeId} | ${row.objective??'talk'} | ${show(row)} | ${show(row.quiet)} | ${show(row.stalled)}`);
  }
}
