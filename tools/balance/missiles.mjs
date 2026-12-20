// Missile matrix: node tools/balance/missiles.mjs [--seeds 20] [--launchers dagkar,capital,anvil,vorchan] [--ship aurora-standard] [--ranges 1000,2000] [--behaviours drift160] [--geometry headon|crossing|rear] [--defense] [--vary-shot-ids] [--steady-error 15] [--out name]
// (also reachable as `node tools/balance/run.mjs --matrix missiles ...`). One in-process run per cell sample (a run is a few simulated seconds, so no worker
// pool is needed; this process is the only one it starts). Writes .tmp/balance/<out>.jsonl and prints the hit rate, mean closest approach and miss causes per cell.
import {mkdirSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {runMissileBench,runGunBench,BEHAVIOURS,LAUNCHERS,GUNSHIPS} from './lib/missile-bench.mjs';
import {fleetWeapons} from '../../packages/sim/faction-fleet.mjs';
import {npcGunnery,missileGuidance,missileFlight,aimError} from '../../packages/sim/flight-combat.mjs';

const here=dirname(fileURLToPath(import.meta.url)),outDir=join(here,'..','..','.tmp','balance');
const args=process.argv.slice(2),option=(name,fallback)=>{const at=args.indexOf('--'+name);return at>=0&&args[at+1]&&!args[at+1].startsWith('--')?args[at+1]:fallback;};
const seeds=Number(option('seeds',20)),launchers=option('launchers',Object.keys(LAUNCHERS).join(',')).split(','),
  ranges=option('ranges','1000,2000,3000,4000').split(',').map(Number),behaviours=option('behaviours',BEHAVIOURS.join(',')).split(',');
mkdirSync(outDir,{recursive:true});
// In-memory tuning probes (nothing is written): --lead, --rail-lead, --lead-max set npcGunnery; --guidance-gain, --missile-turn-scale are for the missile cells.
for(const [flag,key] of [['lead','leadFactor'],['rail-lead','railLeadFactor'],['lead-max','leadMaxSeconds']])if(option(flag))npcGunnery[key]=Number(option(flag));
if(option('gun-scale'))aimError.gunScale=Number(option('gun-scale'));
if(option('track'))missileGuidance.trackSeconds=Number(option('track'));
if(option('guidance-gain'))missileGuidance.leadGain=Number(option('guidance-gain'));
if(option('steady-gain'))missileGuidance.steadyGain=Number(option('steady-gain'));
if(option('steady-error'))missileGuidance.steadyError=Number(option('steady-error'));
for(const [flag,id] of [['dagkar-turn','dagkarMissile'],['capital-turn','capitalMissile']])if(option(flag))fleetWeapons[id].turnRate=Number(option(flag));
if(option('end-turn'))missileFlight.endTurn=Number(option('end-turn'));
if(option('end-speed'))missileFlight.endSpeed=Number(option('end-speed'));
if(args.includes('--guns')){
  // NPC gunnery: node tools/balance/missiles.mjs --guns [--hulls starfury,hyperion,artemis,frazi,vorchan] [--ranges 1000,2000,3000] [--behaviours straight,average]
  const hulls=option('hulls',Object.keys(GUNSHIPS).join(',')).split(','),gunRanges=option('ranges','1000,2000,3000').split(',').map(Number),
    gunBehaviours=option('behaviours','straight,average').split(',');
  console.log('hull      weapon         range  behaviour  n   fired  hit%   meanFiredAt   (weapon.range)');
  for(const hullId of hulls)for(const behaviour of gunBehaviours)for(const range of gunRanges){
    let fired=0,hits=0,distance=0;const all=[];
    for(let seed=1;seed<=seeds;seed++){const run=runGunBench({hullId,range,behaviour,moving:args.includes('--moving'),ship:option('ship',undefined)},seed);fired+=run.fired;hits+=run.hits;distance+=run.firedAt.reduce((a,b)=>a+b,0);all.push(...run.shots);}
    if(args.includes('--moving')&&all.length){
      const mean=key=>Math.round(all.reduce((a,s)=>a+s[key],0)/all.length*10)/10,near=all.filter(s=>s.closest<=60).length,cross=all.map(s=>s.miss).filter(m=>m!==null).sort((a,b)=>a-b),median=cross.length?cross[cross.length>>1]:'-',signed=all.filter(s=>s.leadErr!==undefined).map(s=>s.leadErr),meanLeadErr=signed.length?Math.round(signed.reduce((a,b)=>a+b,0)/signed.length):'-';
      console.log(`  [moving] shots ${all.length}  meanFaceErr ${mean('faceDeg')}deg  meanAxisErr ${mean('axisDeg')}deg  meanClosest ${mean('closest')}m  within60m ${Math.round(near/all.length*100)}%  medianCrossTrackMiss ${median}m  meanSignedLeadErr ${meanLeadErr}m (+ under-led)  shotSpeed ${all[0].shotSpeed}  npcSpeed ${mean('npcSpeed')}`);
    }
    const weapon=fleetWeapons[GUNSHIPS[hullId]];
    console.log([hullId.padEnd(8),GUNSHIPS[hullId].padEnd(14),String(range).padEnd(5),behaviour.padEnd(9),String(seeds).padEnd(3),String(fired).padEnd(5),
      (fired?Math.round(Math.min(1,hits/fired)*100)+'%':'-').padEnd(5),String(fired?Math.round(distance/fired):'-').padEnd(12),weapon.range].join('  '));
  }
  process.exit(0);
}
const rows=[],lines=[];
for(const launcher of launchers)for(const behaviour of behaviours)for(const range of ranges){
  const missiles=[];
  for(let seed=1;seed<=seeds;seed++){
    const run=runMissileBench({launcher,range,behaviour,ship:option('ship',undefined),geometry:option('geometry',undefined),defense:args.includes('--defense'),varyShotIds:args.includes('--vary-shot-ids')},seed);
    for(const m of run.missiles)missiles.push(m);
    lines.push(JSON.stringify({launcher,range,behaviour,seed,missiles:run.missiles,launched:run.launched}));
  }
  const n=missiles.length,hits=missiles.filter(m=>m.hit).length,causes={};
  for(const m of missiles)if(!m.hit)causes[m.cause]=(causes[m.cause]??0)+1;
  const miss=missiles.filter(m=>!m.hit);
  const blasts=missiles.filter(m=>m.blast).length,splashHits=missiles.filter(m=>m.splashDamage>0).length;
  rows.push({launcher,behaviour,range,n,meanLaunch:n?Math.round(missiles.reduce((a,m)=>a+m.launchRange,0)/n):null,hitRate:n?hits/n:null,meanMiss:miss.length?Math.round(miss.reduce((a,m)=>a+m.miss,0)/miss.length):null,causes,blasts,splashHits});
}
writeFileSync(join(outDir,option('out','missiles')+'.jsonl'),lines.join('\n')+'\n');
console.log('launcher  behaviour  stage  n   launch  hit%  meanMiss  causes  blasts/splash');
for(const r of rows)console.log([r.launcher.padEnd(8),r.behaviour.padEnd(9),String(r.range).padEnd(5),String(r.n).padEnd(3),String(r.meanLaunch??'-').padEnd(6),(r.hitRate===null?'  -':Math.round(r.hitRate*100)+'%').padEnd(5),String(r.meanMiss??'-').padEnd(8),JSON.stringify(r.causes),`${r.blasts}/${r.splashHits}`].join('  '));
