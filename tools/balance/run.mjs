// Balance harness CLI. Usage:
//   node tools/balance/run.mjs --matrix duels|bench|weapons|contracts|missions [--quick] [--seeds N] [--jobs 4] [--filter text]
//        [--skills average,novice,skilled] [--variants] [--groups] [--ranks 0,1] [--wars 0,1] [--override weapons.seeker.damage=45] [--out name]
// Every row is flown by the player model (packages/sim/pilot-model.mjs) at each skill (default all three; 'average' is the headline) with noise
// (a different seed per run: spawn offsets and the model's hand), n = 20 runs per row by default, also with --quick (quick only trims the rows).
// --variants adds the outfitter variants of each ship (real outfitter swaps, lib/catalog.mjs outfitterVariants); --groups adds 2v1 and wing duels.
// Raw per-run records are appended to .tmp/balance/<matrix>.jsonl (a rerun skips rows already there); `node tools/balance/ratings.mjs` rates the
// ships from the duels, `node tools/balance/aggregate.mjs` builds the older report tables, `node tools/balance/sweep.mjs` runs sensitivity sweeps.
import {fork} from 'node:child_process';
import {mkdirSync,existsSync,readFileSync,appendFileSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {rankOfLevel} from '../../packages/sim/combat-rank-scaling.mjs';
import {playerShips,enemyHulls,contractPool,storyMissions,shipsForRank,shipsForChapter,allPlayerWeapons,enemyShipRow,outfitterVariants} from './lib/catalog.mjs';

const here=dirname(fileURLToPath(import.meta.url)),root=join(here,'..','..'),outDir=join(root,'.tmp','balance');
const args=process.argv.slice(2),flag=name=>args.includes('--'+name),option=(name,fallback)=>{const at=args.indexOf('--'+name);return at>=0&&args[at+1]&&!args[at+1].startsWith('--')?args[at+1]:fallback;};
export const SKILL_LIST=['average','novice','skilled'];
export const DEFAULT_SEEDS=20;

export function buildJobs(matrix,{quick=false,seeds,filter,skills=SKILL_LIST,variants=false,groups=false,levels,wars}={}){
  const rows=[];
  const n=seeds??DEFAULT_SEEDS,add=(row,count=n)=>rows.push({...row,n:count});
  for(const skill of skills){
    const tag=' ['+skill+']';
    if(matrix==='duels'||matrix==='bench'){
      const base=quick?playerShips.filter(s=>['meridian-courier','aurora-standard','frazi-retrofit'].includes(s.loadout)):playerShips;
      // a ship row: the default fit, and with --variants every outfitter variant (price = ship plus the swapped part)
      const ships=base.flatMap(ship=>[{...ship,fit:ship.loadout,swap:null},...(variants?outfitterVariants(ship.loadout).slice(0,quick?4:99).map(v=>({...ship,fit:v.id,swap:v.swap,price:v.price,special:ship.special})):[])]);
      if(matrix==='duels'){
        const enemies=quick?['starfury','frazi','thentus']:enemyHulls;
        for(const ship of ships)for(const enemy of enemies){
          const label=ship.fit+(ship.swap?' {'+ship.swap+'}':'');
          add({matrix,key:label+' vs '+enemy+tag,type:'duel',spec:{ship:ship.fit,enemy,kind:skill,limit:quick?90:150},ship:ship.loadout,fit:ship.fit,swap:ship.swap,price:ship.price,special:ship.special,enemy,skill});
          if(groups&&['starfury','frazi'].includes(enemy)){
            add({matrix,key:label+' vs 2x'+enemy+tag,type:'duel',spec:{ship:ship.fit,enemy,enemies:2,kind:skill,limit:150},ship:ship.loadout,fit:ship.fit,swap:ship.swap,price:ship.price,special:ship.special,enemy,skill,group:'2v1'});
            add({matrix,key:label+' +wing vs 2x'+enemy+tag,type:'duel',spec:{ship:ship.fit,enemy,enemies:2,wing:true,kind:skill,limit:150},ship:ship.loadout,fit:ship.fit,swap:ship.swap,price:ship.price,special:ship.special,enemy,skill,group:'wing'});
          }
        }
      }else for(const ship of ships.filter(s=>!/caravan/.test(s.loadout)))for(const band of ['close','medium','long'])
        add({matrix,key:ship.fit+' ttk '+band+tag,type:'bench',spec:{type:'ttk',ship:ship.fit,band,kind:skill},ship:ship.loadout,fit:ship.fit,swap:ship.swap,band,skill,bench:'ttk'}),
        band==='medium'&&add({matrix,key:ship.fit+' sustain'+tag,type:'bench',spec:{type:'sustain',ship:ship.fit,band:'medium',kind:skill},ship:ship.loadout,fit:ship.fit,swap:ship.swap,skill,bench:'sustain'});
    }else if(matrix==='contracts'){
      // Contract LEVELS (0-12, 2026-11-28): each level is flown in the typical ship of the combat rank whose floor it has reached.
      const levelList=levels??(quick?[0,4,8]:[0,1,2,3,4,5,6,7,8,9,10,11,12]),pool=contractPool().filter(entry=>quick?['intercept|war0','convoy|war0','strike|war1|narn'].includes(entry.key):true);
      for(const entry of pool)for(const level of levelList){
        if(wars&&!wars.includes(entry.war))continue;
        const rank=rankOfLevel(level),loadout=shipsForRank(rank).typical;
        add({matrix,key:entry.key+' l'+level+' typical'+tag,type:'mission',source:'contract',missionKey:entry.key,variant:entry.variant,war:entry.war,rank,level,role:'typical',loadout,kind:skill,skill});
      }
    }else if(matrix==='missions'){
      const chapters=quick?[1]:[1,2,3];
      for(const entry of storyMissions()){
        if(!chapters.includes(entry.chapter))continue;
        if(quick&&entry.id!=='ch1-firing-line')continue;
        const ships=shipsForChapter(entry.chapter);
        const roles=[['typical',ships.typical],...(ships.weakest!==ships.typical?[['weakest',ships.weakest]]:[]),...(ships.strongest!==ships.typical?[['strongest',ships.strongest]]:[])];
        for(const [role,loadout] of roles){
          if(quick&&role!=='typical')continue;
          add({matrix,key:entry.id+' '+role+tag,type:'mission',source:'story',missionKey:entry.id,chapter:entry.chapter,missionKind:entry.kind,role,loadout,rank:Math.min(4,entry.chapter-1),kind:skill,skill});
        }
      }
    }
  }
  const wanted=filter?rows.filter(row=>row.key.includes(filter)):rows;
  const jobs=[];
  for(const row of wanted)for(let seed=1;seed<=row.n;seed++)jobs.push({row,seed,job:row.type==='duel'?{type:'duel',spec:row.spec,seed}:row.type==='bench'?{type:'bench',spec:row.spec,seed}
    :{type:'mission',source:row.source,key:row.missionKey,loadout:row.loadout,rank:row.rank,level:row.level,kind:row.kind,seed}});
  return jobs;
}

function done(file){
  const keys=new Set();
  if(existsSync(file))for(const line of readFileSync(file,'utf8').split('\n')){if(!line.trim())continue;try{const r=JSON.parse(line);keys.add(r.rowKey+'#'+r.seed);}catch{}}
  return keys;
}

export async function runJobs(jobs,{file,parallel=4,log=console.log,override=null}={}){
  const skip=file?done(file):new Set(),todo=jobs.filter(item=>!skip.has(item.row.key+'#'+item.seed));
  log(`${jobs.length} runs, ${jobs.length-todo.length} already done, ${todo.length} to run on ${parallel} workers`);
  const results=[];
  if(!todo.length)return results;
  const started=Date.now(),env={...process.env,...(override?{B5_BALANCE_OVERRIDE:JSON.stringify(override)}:{})};
  let next=0,finished=0,failures=0;
  await new Promise(resolve=>{
    const feed=worker=>{
      if(next>=todo.length){worker.kill();if(finished===todo.length)resolve();return;}
      const item=todo[next++];
      worker.current=item;
      worker.send({id:todo.indexOf(item),job:item.job});
    };
    for(let i=0;i<Math.min(parallel,todo.length);i++){
      const worker=fork(join(here,'worker.mjs'),[],{stdio:['ignore','inherit','inherit','ipc'],execArgv:[],env});
      worker.on('message',message=>{
        if(message.ready){feed(worker);return;}
        const item=worker.current;
        const record=message.error?{error:message.error,won:false,cause:'harness error'}:message.record;
        if(message.error)failures++;
        const line={rowKey:item.row.key,row:{...item.row,spec:undefined},seed:item.seed,...record};
        results.push(line);
        if(file)appendFileSync(file,JSON.stringify(line)+'\n');
        finished++;
        if(finished%25===0||finished===todo.length)log(`  ${finished}/${todo.length} runs, ${((Date.now()-started)/1000).toFixed(0)} s, ${failures} harness errors`);
        feed(worker);
      });
      worker.on('exit',()=>{if(finished===todo.length)resolve();});
    }
  });
  return results;
}

export function parseOverrides(text){
  if(!text)return null;
  return Object.fromEntries(text.split(',').map(pair=>{const [path,value]=pair.split('=');return [path,Number.isNaN(Number(value))?value:Number(value)];}));
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const matrix=option('matrix');
  mkdirSync(outDir,{recursive:true});
  if(matrix==='weapons'){
    const table={weapons:allPlayerWeapons(),enemyShips:enemyHulls.map(enemyShipRow),playerShips};
    writeFileSync(join(outDir,'weapons.json'),JSON.stringify(table,null,1));
    console.log('weapons table written: '+table.weapons.length+' weapons, '+table.enemyShips.length+' enemy hulls, '+playerShips.length+' player ships (.tmp/balance/weapons.json); measured numbers come from the duels, bench, contracts and missions runs');
  }else if(['duels','bench','contracts','missions'].includes(matrix)){
    const quick=flag('quick'),file=join(outDir,(option('out')??matrix+(quick?'-quick':''))+'.jsonl');
    const skills=(option('skills')??option('pilot','average,novice,skilled')).split(',');
    const jobs=buildJobs(matrix,{quick,seeds:option('seeds')?Number(option('seeds')):undefined,filter:option('filter'),skills,variants:flag('variants'),groups:flag('groups'),
      levels:(option('levels')??option('ranks'))?.split(',').map(Number),wars:option('wars')?.split(',').map(Number)});
    await runJobs(jobs,{file,parallel:Number(option('jobs',4)),override:parseOverrides(option('override'))});
    console.log('raw records: '+file);
  }else{console.log('usage: node tools/balance/run.mjs --matrix duels|bench|weapons|contracts|missions [--quick] [--seeds N] [--jobs 4] [--filter text] [--skills average,novice,skilled] [--variants] [--groups] [--ranks 0,1] [--wars 0,1] [--override path=value] [--out name]');process.exitCode=1;}
}
