// What a sweep has to do: the stages, breadth first, and the runs of each stage that have no result yet.
import {existsSync,mkdirSync,readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {missions} from './mission-start.mjs';
import {planForks,planPayoffs,payoffs} from './forks.mjs';
import {planRoutes} from './mission-routes.mjs';

const groups={all:()=>true,authored:row=>!row.contract,contracts:row=>row.contract,escorts:row=>/"type":"(escort|defend)"/.test(JSON.stringify(row.nodes))};
/** The whole clean set. Every mission is flown once before any is flown twice. */
export const SWEEP=[
  {wanted:'all',players:['fighter']},{wanted:'all',players:['newcomer']},{wanted:'escorts',players:['idle','follower']},
  {wanted:'authored',players:['late','lost','fickle'],routes:'mixed'},{wanted:'authored',players:['fighter'],routes:'forks'},{wanted:'authored',players:['fighter'],routes:'payoffs'},
  {wanted:'all',players:['fighter'],routes:'rest',seeds:[2]}];
const results=folder=>existsSync(folder)?readdirSync(folder).filter(name=>name.endsWith('.json')).map(name=>JSON.parse(readFileSync(join(folder,name),'utf8'))).filter(row=>row.mission):[];
/** The runs of one stage: {todo:[job], done}. `rest` plans from the results so far, the other routes from the missions alone. */
export function stageRuns({wanted='authored',players=['newcomer'],routes='main',seeds=[1],minutes=40},{folder,label}){
  mkdirSync(folder,{recursive:true});
  const chosen=missions.filter(row=>!row.retired).filter(groups[wanted]??(row=>wanted.split(',').includes(row.id))),old=routes==='rest'?results(folder):[],todo=[];let done=0;
  // The answers of a mission that a finished run already took to an end.
  const ended=id=>new Set(old.filter(run=>run.mission===id&&run.status!=='unfinished').flatMap(run=>run.choices.filter(choice=>choice.id).map(choice=>choice.node+'/'+choice.id)));
  // forks: every answer from the same start; payoffs: a later mission after each answer of the earlier ones.
  const later=routes==='payoffs'?payoffs(missions.filter(row=>!row.contract&&!row.retired)):[];
  const plans=new Map(chosen.map(row=>[row.id,routes==='forks'?planForks(row).runs:routes==='payoffs'?planPayoffs(row,later):planRoutes(row,ended(row.id)).routes]));
  const named=['forks','payoffs'].includes(routes),turns=named||['all','rest'].includes(routes)?40:1;
  for(const seed of seeds)for(const [nth,player] of players.entries())for(let turn=0;turn<turns;turn++)for(const row of chosen){
    const list=plans.get(row.id),at=routes==='mixed'?(nth+1)%Math.max(1,list.length):turn,first=list[at],route=routes==='main'&&first?.given.length?undefined:first;if((at||named||routes==='rest')&&!route)continue;
    const name=named?route.name:routes==='rest'?'rest-'+route.targets[0].replace('/','-'):at?'route-'+(at+1):'main';
    const out=join(folder,[row.id,'v'+row.version,name,player,'s'+seed,label].join('.')+'.json');
    if(existsSync(out))done++;else todo.push({mission:row.id,player,seed:+seed,name,route:route?.answers??[],given:route?.given??[],targets:route?.targets??[],...(route?.after&&{after:route.after}),minutes,label,out});
  }
  return {todo,done};
}
/** Seconds a run takes: the mean of those in the folder, or what they took when this was written. */
export function secondsPerRun(folder,fallback=45){const rows=results(folder).filter(row=>row.wall);return rows.length>5?rows.reduce((sum,row)=>sum+row.wall+4,0)/rows.length:fallback;}
