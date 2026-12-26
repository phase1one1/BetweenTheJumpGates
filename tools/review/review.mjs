// The automatic part of the mission review: flies the missions with the playtest harness, records what the world does, and applies the rules.
// Run through scripts/mission-review.mjs. One JSON argument: {missions:[ids] or null for all, jobs, folder, label, brief}
//   brief: true flies one pilot and one with his hands off instead of six, for a pass over the whole campaign.
import {mkdirSync,readdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {harnessHash} from '../playtest/version.mjs';
import {pathTo} from '../playtest/mission-routes.mjs';
import {exitsOf,isFlown,reachOf} from '../playtest/mechanics.mjs';
import {readCard} from '../reports/storyboard/card.mjs';
import {ownerFlights} from './owner-log.mjs';
import {crashesOf,linesOf,pastSave,pool,read} from './flights.mjs';
import {root} from './places.mjs';
import {RULES} from './rules.mjs';
import limits from './limits.json' with {type:'json'};
import waivers from './waivers.json' with {type:'json'};

const {missions:asked,jobs=2,folder,label:revision='local',brief=false}=JSON.parse(process.argv[2]),label=revision+'-'+harnessHash();
const missions=asked??missionDefinitions.filter(row=>['campaign','arc'].includes(row.kind)&&!row.contract).map(row=>row.id);
const fresh=file=>read(file)?.label===label;

/** The flights of a mission, those already made by this harness and revision included. */
async function fly(definition){
  const out=join(folder,definition.id,'flights');mkdirSync(out,{recursive:true});
  const saves=new Map(),of=async(character,player,name='',more={})=>{
    const save=join(out,`${label}.${character}.gz`);
    if(!saves.has(character))saves.set(character,await pastSave(save,{character,to:definition.id,label}));if(!saves.get(character))return null;
    return ['tools/playtest/mission-run.mjs',{mission:definition.id,past:character,player,seed:1,label,name:character+(name&&' '+name),save,out:join(out,[character,player,name,'json'].filter(Boolean).join('.')),...more}];};
  const go=async wanted=>{const rows=[];for(const row of wanted){const job=await of(...row);if(job&&!fresh(job[1].out))rows.push(job);}await pool(rows,jobs);};
  await go(brief?[['order','fighter'],['order','pauser']]:[['order','fighter'],['ambition','fighter'],['mixed','fighter'],['order','idle'],['order','follower'],['order','pauser']]);
  const runs=()=>readdirSync(out).filter(name=>name.endsWith('.json')).map(name=>read(join(out,name))).filter(row=>row?.label===label&&row.steps);
  // An offer that only another past gets.
  if(brief&&!runs().length)for(const character of ['ambition','mixed']){await go([[character,'fighter'],[character,'pauser']]);if(runs().length)break;}
  const flown=id=>isFlown(definition.nodes[id]),seenBy=rows=>new Set(rows.flatMap(run=>run.steps.map(step=>step.node)));
  // The hands-off pilot stops short where that costs him the mission. He tries again, with the past of a pilot who got through, and takes his
  // hands off only in the steps he has not come to yet.
  for(let more=0;more<(brief?1:2);more++){
    const tries=runs().filter(run=>run.player==='pauser'),seen=seenBy(tries),through=runs().find(run=>run.player==='fighter'&&run.status==='success'),noPause=[...seen].filter(id=>definition.nodes[id]);
    if(!tries.length||!through||![...seenBy([through])].some(id=>definition.nodes[id]&&flown(id)&&!seen.has(id)))break;
    await go([[through.past,'pauser','again-'+(more+1),{noPause}]]);
  }
  // Steps that no flight has seen: gives the answers that lead there, and lets the steps on the way go wrong that have to.
  const tried=new Set();
  for(const id of reachOf(definition).all.filter(flown)){
    if(tried.size>=(brief?1:4))break;if(seenBy(runs().filter(run=>run.player==='fighter')).has(id))continue;
    const path=pathTo(definition,edge=>edge.to===id);if(!path)continue;
    const route=path.filter(edge=>edge.label).map(edge=>edge.label),letFail=path.filter(edge=>flown(edge.node)&&!exitsOf(definition.nodes[edge.node]).done.includes(edge.to)).map(edge=>edge.node),key=JSON.stringify([route,letFail]);
    if(!route.length&&!letFail.length||tried.has(key))continue;tried.add(key);
    await go([[runs()[0]?.past??'order','fighter','to-'+id,{route,letFail}]]);
  }
  return runs();
}
const cardOf=id=>readCard(root,missionDefinitions.find(row=>row.id===id))?.block??null;
let blocked=0;
for(const id of missions){
  const definition=missionDefinitions.find(row=>row.id===id);if(!definition){console.error('There is no mission '+id);process.exit(2);}
  const runs=await fly(definition),log=ownerFlights(definition),given={definition,definitions:missionDefinitions,runs,log:log.rows,limits,waivers,cardOf};
  const rules=RULES.map(rule=>rule(given)),crashed=crashesOf(runs),blocks=rules.reduce((n,row)=>n+row.blocks.length,0)+crashed.length;blocked+=blocks>0;
  const lines=[`${definition.title} (${id}, version ${definition.version}): ${blocks?blocks+' BLOCK'+(blocks>1?'S':''):'nothing blocks it'}`,
    `  Flown: ${runs.map(run=>`${run.name} ${run.player} ${run.status} ${run.seconds} s`).join('; ')||'nothing: no test pilot is offered it'}. The owner’s log: ${log.rows.length} flight(s) of this version${log.others?', '+log.others+' of others, not used':''}.`];
  lines.push(...linesOf(rules,crashed));
  console.log(lines.join('\n')+'\n');mkdirSync(join(folder,id),{recursive:true});
  writeFileSync(join(folder,id,'review.txt'),lines.join('\n')+'\n');
  writeFileSync(join(folder,id,'review.json'),JSON.stringify({mission:id,chapter:definition.chapter,version:definition.version,label,blocks,flights:runs.map(run=>({name:run.name,player:run.player,status:run.status,seconds:run.seconds,done:run.done})),rules}));
}
if(missions.length>1)console.log(`${blocked} of ${missions.length} missions are blocked.`);
process.exit(blocked?1:0);
