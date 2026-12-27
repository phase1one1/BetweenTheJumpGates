// The automatic part of the mission review: flies the missions with the playtest harness, records what the world does, and applies the rules.
// Run through scripts/mission-review.mjs. One JSON argument: {missions:[ids] or null for all, jobs, folder, label, brief}
//   brief: true flies one pilot and one with his hands off instead of six, for a pass over the whole campaign.
// A flight that the pilot spoilt is flown again with another seed, twice at most, and the rules read the usable ones (tools/review/flights.mjs, chosen).
// The bad ones stay on disk and are listed. A step nobody reached is named, with the reason, and gets no verdict.
import {mkdirSync,readdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {harnessHash} from '../playtest/version.mjs';
import {clearOld} from './frozen.mjs';
import {pathTo} from '../playtest/mission-routes.mjs';
import {exitsOf,isFlown,reachOf} from '../playtest/mechanics.mjs';
import {readCard} from '../reports/storyboard/card.mjs';
import {ownerFlights} from './owner-log.mjs';
import {chosen,crashesOf,headline,linesOf,linesOfFlights,pastSave,flyAll,read} from './flights.mjs';
import {root} from './places.mjs';
import {applyRules} from './ledger.mjs';
import limits from './limits.json' with {type:'json'};
import waivers from './waivers.json' with {type:'json'};

const {missions:asked,jobs=2,folder,label:revision='local',brief=false}=JSON.parse(process.argv[2]),label=revision+'-'+harnessHash();
const missions=asked??missionDefinitions.filter(row=>['campaign','arc'].includes(row.kind)&&!row.contract).map(row=>row.id);
const fresh=file=>read(file)?.label===label;
clearOld(folder);

// The other seeds of a flight that has to be made again.
const SEEDS=[11,21];

/** The flights of a mission, those already made by this harness and revision included: {runs, missing: the flown steps nobody came to, with the reason}. */
async function fly(definition){
  const out=join(folder,definition.id,'flights');mkdirSync(out,{recursive:true});
  const saves=new Map(),of=async(character,player,name='',more={})=>{
    const save=join(out,`${label}.${character}.gz`),group=[character,player,name].filter(Boolean).join('.'),seed=more.seed??1;
    if(!saves.has(character))saves.set(character,await pastSave(save,{character,to:definition.id,label}));if(!saves.get(character))return null;
    return ['tools/playtest/mission-run.mjs',{mission:definition.id,past:character,player,seed,label,group,name:character+(name&&' '+name)+(seed>1?' seed '+seed:''),save,out:join(out,[group,seed>1&&'seed-'+seed,'json'].filter(Boolean).join('.')),...more}];};
  const files=()=>readdirSync(out).filter(name=>name.endsWith('.json')).map(name=>read(join(out,name))).filter(row=>row?.label===label),runs=()=>files().filter(row=>row.steps),used=()=>chosen(runs()).used;
  const start=async wanted=>{const rows=[];for(const row of wanted){const job=await of(...row);if(job&&!fresh(job[1].out))rows.push(job);}await flyAll(rows,jobs);};
  /** Makes these flights. One that says nothing about the mission is made again with another seed, twice at most. */
  const go=async wanted=>{
    await start(wanted);
    for(const seed of SEEDS){
      const good=new Set(chosen(runs()).judged.filter(row=>row.verdict.usable).map(row=>row.run.job.group)),bad=wanted.filter(([character,player,name])=>{const group=[character,player,name].filter(Boolean).join('.');return !good.has(group)&&runs().some(run=>run.job.group===group);});
      if(!bad.length)return;await start(bad.map(([character,player,name,more])=>[character,player,name,{...more,seed}]));
    }
  };
  await go(brief?[['order','fighter'],['order','pauser']]:[['order','fighter'],['ambition','fighter'],['mixed','fighter'],['order','idle'],['order','follower'],['order','pauser']]);
  // An offer that only another past gets.
  if(brief&&!runs().length)for(const character of ['ambition','mixed']){await go([[character,'fighter'],[character,'pauser']]);if(runs().length)break;}
  const flown=id=>isFlown(definition.nodes[id]),seenBy=rows=>new Set(rows.flatMap(run=>run.steps.map(step=>step.node)));
  // A step that a pilot lost without a mistake of his own: only other tries can tell whether it is the mission's fault. Two more of the same pilot.
  if(!brief){
    const lost=[...new Map(chosen(runs()).judged.filter(({run,verdict})=>run.player==='fighter'&&verdict.fault==='not known'&&verdict.usable).map(({run,verdict})=>[verdict.step,run.past])).values()];
    await start([...new Set(lost)].flatMap(character=>SEEDS.map(seed=>[character,'fighter','',{seed}])));
  }
  // The hands-off pilot stops short where that costs him the mission. He tries again, with the past of a pilot who got through, and takes his
  // hands off only in the steps he has not come to yet.
  for(let more=0;more<(brief?1:2);more++){
    const tries=used().filter(run=>run.player==='pauser'),seen=seenBy(tries),through=used().find(run=>run.player==='fighter'&&run.status==='success'),noPause=[...seen].filter(id=>definition.nodes[id]);
    if(!tries.length||!through||![...seenBy([through])].some(id=>definition.nodes[id]&&flown(id)&&!seen.has(id)))break;
    await go([[through.past,'pauser','again-'+(more+1),{noPause}]]);
  }
  // Steps that no pilot who plays has seen: gives the answers that lead there, and lets the steps on the way go wrong that have to.
  const all=reachOf(definition).all.filter(flown),unseen=()=>{const seen=seenBy(used().filter(run=>run.player==='fighter'));return all.filter(id=>!seen.has(id));},routes=new Map();
  for(const id of unseen()){
    const path=pathTo(definition,edge=>edge.to===id);if(!path)continue;
    const route=path.filter(edge=>edge.label).map(edge=>edge.label),letFail=path.filter(edge=>flown(edge.node)&&!exitsOf(definition.nodes[edge.node]).done.includes(edge.to)).map(edge=>edge.node),key=JSON.stringify([route,letFail]);
    if((route.length||letFail.length)&&!routes.has(key)&&routes.size<(brief?1:4))routes.set(key,[runs()[0]?.past??'order','fighter','to-'+id,{route,letFail}]);
  }
  await go([...routes.values()]);
  // Still not seen: a flight that begins there (tools/playtest/scene.mjs). It sets what the way there needs from before the mission. The last try
  // puts the pilot at the step without flying up to it.
  const STARTS=brief?[['order'],['ambition']]:[['order'],['mixed'],['ambition'],['order','put']];
  for(const [character,put] of STARTS)await go(unseen().map(id=>[character,'fighter','scene-'+id+(put?'-put':''),{scene:{step:id,count:1,...(put&&{from:id})}}]));
  const missing=[...new Set(all)].filter(id=>!seenBy(used()).has(id)).map(id=>{
    const why=[...new Set(files().filter(row=>!row.steps&&row.job?.scene?.step===id).map(row=>row.why)),...new Set(chosen(runs()).thrown.filter(({run})=>seenBy([run]).has(id)).map(({run,verdict})=>`${run.name} came there, but ${verdict.why}`))];
    return {id,title:definition.nodes[id].title,why:why.join('; ')||'no test pilot came there'};});
  return {runs:runs(),missing};
}
const cardOf=id=>readCard(root,missionDefinitions.find(row=>row.id===id))?.block??null;
let blocked=0;
for(const id of missions){
  const definition=missionDefinitions.find(row=>row.id===id);if(!definition){console.error('There is no mission '+id);process.exit(2);}
  const {runs,missing}=await fly(definition),choice=chosen(runs),log=ownerFlights(definition),given={definition,definitions:missionDefinitions,runs:choice.used,log:log.rows,limits,waivers,cardOf};
  const rules=applyRules(given),crashed=crashesOf(runs),blocks=rules.reduce((n,row)=>n+row.blocks.length,0)+crashed.length;blocked+=blocks>0;
  const lines=[`${definition.title} (${id}, version ${definition.version}): ${headline(rules,crashed,missing.length)}`,
    `  Flown: ${runs.map(run=>`${run.name} ${run.player} ${run.status} ${run.seconds} s`).join('; ')||'nothing: no test pilot is offered it'}. The owner’s log: ${log.rows.length} flight(s) of this version${log.others?', '+log.others+' of others, not used':''}.`];
  lines.push(...linesOfFlights(choice,missing),...linesOf(rules,crashed,missing.length));
  console.log(lines.join('\n')+'\n');mkdirSync(join(folder,id),{recursive:true});
  writeFileSync(join(folder,id,'review.txt'),lines.join('\n')+'\n');
  writeFileSync(join(folder,id,'review.json'),JSON.stringify({mission:id,chapter:definition.chapter,version:definition.version,label,blocks,missing,flights:choice.judged.map(({run,verdict})=>({name:run.name,player:run.player,seed:run.seed,status:run.status,seconds:run.seconds,done:run.done,read:choice.used.includes(run),...verdict})),rules}));
}
if(missions.length>1)console.log(`${blocked} of ${missions.length} missions are blocked.`);
process.exit(blocked?1:0);
