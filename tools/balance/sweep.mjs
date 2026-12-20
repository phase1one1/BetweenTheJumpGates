// Sensitivity sweep: change one content value in memory (never a file) and see what a metric does.
//   node tools/balance/sweep.mjs --param weapons.seeker.damage --values 53,45,40,35 --matrix duels [--filter text] [--skill average] [--seeds 20] [--jobs 12]
//        [--target 15,25]   target band for the metric: the sweep interpolates the value that reaches the band's middle
// matrix duels: metric = mean seconds to win an equal-fighter duel over the filtered rows (win times only), also win rate and health left.
// matrix contracts: metric = mean total health left over contract runs (win rate and death rate reported too).
// Overrides reach the worker processes through B5_BALANCE_OVERRIDE (lib/override.mjs). Raw rows go to .tmp/balance/sweep-<param>-<value>.jsonl.
import {mkdirSync,rmSync,existsSync,readFileSync,writeFileSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildJobs,runJobs} from './run.mjs';

const here=dirname(fileURLToPath(import.meta.url)),root=join(here,'..','..'),outDir=join(root,'.tmp','balance');
const args=process.argv.slice(2),option=(name,fallback)=>{const at=args.indexOf('--'+name);return at>=0&&args[at+1]?args[at+1]:fallback;};
const mean=values=>values.length?values.reduce((a,b)=>a+b,0)/values.length:null;

/** Linear interpolation of the x at which the piecewise-linear y(x) crosses `goal` (the first crossing); null when it never does. */
export function interpolate(points,goal){
  const sorted=points.filter(p=>p.y!==null).sort((a,b)=>a.x-b.x);
  for(let i=1;i<sorted.length;i++){
    const a=sorted[i-1],b=sorted[i];
    if((a.y-goal)*(b.y-goal)<=0&&a.y!==b.y)return a.x+(goal-a.y)*(b.x-a.x)/(b.y-a.y);
  }
  return null;
}
export function metricOf(matrix,lines){
  const ok=lines.filter(l=>!l.error);
  if(matrix==='duels')return {metric:mean(ok.filter(l=>l.won).map(l=>l.seconds)),win:mean(ok.map(l=>l.won?1:0)),left:mean(ok.map(l=>l.totalLeft??0)),runs:ok.length,label:'mean win time (s)'};
  return {metric:mean(ok.map(l=>l.totalLeft??0)),win:mean(ok.map(l=>l.won?1:0)),death:mean(ok.map(l=>l.cause==='pilot destroyed'?1:0)),runs:ok.length,label:'mean health left'};
}

if(process.argv[1]&&process.argv[1].endsWith('sweep.mjs')){
  const param=option('param'),values=(option('values')??'').split(',').map(Number),matrix=option('matrix','duels'),skill=option('skill','average');
  if(!param||!values.length||values.some(Number.isNaN)){console.log('usage: node tools/balance/sweep.mjs --param weapons.seeker.damage --values 53,45,40 --matrix duels|contracts [--filter text] [--skill average] [--seeds 20] [--jobs 12] [--target 15,25]');process.exit(1);}
  mkdirSync(outDir,{recursive:true});mkdirSync(join(here,'reports'),{recursive:true});
  const points=[],rows=[];let label='';
  for(const value of values){
    const file=join(outDir,'sweep-'+param+'-'+value+'.jsonl');
    if(existsSync(file)&&!args.includes('--keep'))rmSync(file);
    const jobs=buildJobs(matrix,{quick:true,seeds:option('seeds')?Number(option('seeds')):undefined,filter:option('filter'),skills:[skill]});
    const results=await runJobs(jobs,{file,parallel:Number(option('jobs',12)),override:{[param]:value},log:()=>{}});
    const result=metricOf(matrix,results);label=result.label;
    points.push({x:value,y:result.metric});rows.push({value,...result});
    console.log(param+' = '+value+': '+result.label+' '+(result.metric?.toFixed(2)??'n/a')+', win '+Math.round((result.win??0)*100)+'%, '+(result.left!==undefined?'health left '+Math.round(result.left*100)+'%':'death '+Math.round((result.death??0)*100)+'%')+', '+result.runs+' runs');
  }
  const band=option('target')?.split(',').map(Number);
  let hit=null;
  if(band){const goal=(band[0]+band[1])/2;hit=interpolate(points,goal);console.log('target band '+band.join('-')+' ('+label+'): '+(hit===null?'not reached inside the swept values (extend them)':param+' ~ '+hit.toFixed(2)+' reaches the middle, '+goal));}
  writeFileSync(join(here,'reports','sweep-'+param.replaceAll('.','-')+'.json'),JSON.stringify({param,matrix,skill,filter:option('filter')??null,rows,target:band??null,interpolated:hit},null,1));
}
