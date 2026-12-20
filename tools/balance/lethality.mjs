// Lethality report (2026-12-12): how fast the player model kills, against how fast the owner kills in his playtest log, term by term.
//   node tools/balance/lethality.mjs [--log <file|folder>...] [--ships a,b] [--enemies a,b] [--tiers skilled,average,novice] [--enemy-tier standard]
//     [--seeds 6] [--limit 120] [--no-log] [--include-temporary]
// Log side: every {kind:'combat'} line, then the fights with one kill, then per hull of the lines (lib/lethality.mjs decompose: fight length,
// kills, and per weapon class trigger rate, hit rate, damage per hit, damage per second). Model side: one duel per ship x enemy x tier x seed
// (lib/duel.mjs runDuel, the fight() path missions fly, no top-up: the fight ends at the kill, the pilot's death or --limit), decomposed the same
// way from the duel's own combat telemetry. The time to kill is the telemetry's fight clock (first shot or hit to the kill), which is how the log
// times a fight. Prints only; writes nothing. Single process, one duel at a time.
import {join,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {readSources} from './lib/calibration.mjs';
import {runDuel} from './lib/duel.mjs';
import {decompose,describe,duelLine,missingFields,median} from './lib/lethality.mjs';
import {SKILLS} from '../../packages/sim/pilot-model.mjs';

const here=dirname(fileURLToPath(import.meta.url)),root=join(here,'..','..');
export const DEFAULTS=Object.freeze({ships:['aurora-standard','frazi-retrofit','flyer-retrofit'],enemies:['salt-jackal'],tiers:['skilled','average','novice'],enemyTier:'standard',seeds:6,limit:120});

export function parseArgs(argv){
  const out={log:[],...DEFAULTS,flags:{}};
  const list=value=>value.split(',').map(item=>item.trim()).filter(Boolean);
  for(let i=0;i<argv.length;i++){
    const arg=argv[i],name=arg.replace(/^--/,'');
    if(['no-log','include-temporary'].includes(name)){out.flags[name]=true;continue;}
    const value=argv[++i];
    if(value===undefined||value.startsWith('--'))throw new Error(arg+' needs a value');
    if(name==='log')out.log.push(value);
    else if(name==='ships'||name==='enemies')out[name]=list(value);
    else if(name==='tiers'){out.tiers=list(value);for(const tier of out.tiers)if(!SKILLS[tier])throw new Error('unknown tier '+tier);}
    else if(name==='enemy-tier')out.enemyTier=value;
    else if(name==='seeds'||name==='limit'){const n=Number(value);if(!Number.isInteger(n)||n<=0)throw new Error(arg+' needs a whole positive number');out[name]=n;}
    else throw new Error('unknown option '+arg);
  }
  return out;
}

/** Duels of one tier in one ship against one enemy: {lines, wins, ttk:[s], medianTtk, decomposition}. */
export function modelDuels({ship,enemy,tier,enemyTier='standard',seeds=6,limit=120}){
  const lines=[];
  for(let seed=1;seed<=seeds;seed++)lines.push(duelLine(runDuel({ship,enemy,kind:tier,path:'fight',limit,tier:enemyTier},seed)));
  const won=lines.filter(line=>line.won),ttk=won.map(line=>line.seconds);
  return {lines,wins:won.length,ttk,medianTtk:median(ttk),healthy:lines.filter(line=>!line.died).length,decomposition:decompose(lines)};
}

export function lethality(options){
  const rows=[];
  if(!options.flags['no-log']){
    const sources=options.log.length?options.log:[join(root,'logs','playtest')];
    const {fights}=readSources(sources,{includeTemporary:!!options.flags['include-temporary']});
    rows.push('== Log ('+fights.length+' combat lines)');
    rows.push(...describe('all fights',decompose(fights)));
    rows.push(...describe('one-kill fights',decompose(fights.filter(line=>line.kills===1))));
    const hulls=[...new Set(fights.map(line=>line.hull).filter(Boolean))];
    for(const hull of hulls){const some=fights.filter(line=>line.hull===hull&&line.kills===1);if(some.length>=10)rows.push(...describe('one-kill fights, hull '+hull,decompose(some)));}
    rows.push('  not in the log: '+missingFields(fights).join('; '));
  }
  rows.push('== Model duels (fight() path, '+options.seeds+' seeds, enemy tier '+options.enemyTier+', limit '+options.limit+' s)');
  for(const ship of options.ships)for(const enemy of options.enemies)for(const tier of options.tiers){
    const result=modelDuels({ship,enemy,tier,enemyTier:options.enemyTier,seeds:options.seeds,limit:options.limit});
    rows.push(`${tier} in ${ship.split('~')[0]} vs ${enemy} (${options.enemyTier}): won ${result.wins}/${options.seeds}, survived ${result.healthy}/${options.seeds}, `+
      `median time to kill ${result.medianTtk===null?'n/a':result.medianTtk.toFixed(1)+' s'} [${result.ttk.map(s=>s.toFixed(1)).join(', ')}]`);
    rows.push(...describe('  telemetry',result.decomposition).map(row=>'  '+row));
  }
  return rows;
}

if(import.meta.url===pathToFileURL(process.argv[1]).href){
  try{console.log(lethality(parseArgs(process.argv.slice(2))).join('\n'));}
  catch(error){console.error(error.message);process.exitCode=1;}
}
