// The automatic rules for a single scene of a mission: the flights begin at one step, as a player comes to it (tools/playtest/scene.mjs).
// Run through scripts/mission-review.mjs --scene. One JSON argument: {mission, scene, count, jobs, folder, label}
// Writes <mission>/scenes/<scene>/scene.txt and flights/. It is a tool for working on a scene. It is no review, and nothing here passes the gate.
import {existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {harnessHash} from '../playtest/version.mjs';
import {clearOld} from './frozen.mjs';
import {CHARACTERS} from '../playtest/past.mjs';
import {isFlown} from '../playtest/mechanics.mjs';
import {sayGiven,wayTo} from '../playtest/scene.mjs';
import {readCard} from '../reports/storyboard/card.mjs';
import {ownerFlights} from './owner-log.mjs';
import {chosen,crashesOf,headline,linesOf,linesOfFlights,pastSave,flyAll,read} from './flights.mjs';
import {root} from './places.mjs';
import {applyRules} from './ledger.mjs';
import limits from './limits.json' with {type:'json'};
import waivers from './waivers.json' with {type:'json'};

export const NO_REVIEW='A SINGLE SCENE, NOT A REVIEW. It never counts as passing the gate: run the whole mission for that.';
/** Leaves of the rules' findings what is about these steps. The others were not flown, and that is no fault of the scene. */
export function onlySteps(rules,steps,definition){
  const wanted=new Set(steps),names=steps.map(id=>`“${definition.nodes[id]?.title??id}”`);
  return rules.map(rule=>{const rows=rule.rows?.filter(row=>wanted.has(row.id));return {...rule,...(rows&&{rows,chances:rows.length}),blocks:rule.blocks.filter(row=>wanted.has(row.step)),
    ...(rule.waived&&{waived:rule.waived.filter(row=>wanted.has(row.step))}),notes:rule.notes.filter(row=>names.some(name=>row.includes(name)))};});
}
/** How the pilots came to the scene, in words. */
export function sayHow(scene,run,definition){
  const name=id=>`“${definition.nodes[id]?.title??id}” (${id})`;
  return [`  Reached as the ${run.past} pilot (${CHARACTERS[run.past].says}), in the ship of the chapter: ${scene.walked.length?'walked '+scene.walked.join(' → ')+' without flying':'nothing walked'}, then ${scene.flown.length?`played ${scene.flown.join(' → ')} in ${scene.seconds} s`:'the scene begins at once'}.`,
    scene.from===scene.step&&!scene.docked?`  No test pilot could fly to ${name(scene.step)}, so the pilot was put where the step before it ends. Speed, damage and the places of other ships are not what a player would have.`:'',
    '  Set for it, because the way there needs it: '+(scene.set.join('; ')||'nothing')+'.',scene.chance.length?'  On the way, only the play decides: '+scene.chance.join('; ')+'.':''].filter(Boolean);
}

async function main(){
  const {mission,scene:step,count=1,jobs=2,folder,label:revision='local'}=JSON.parse(process.argv[2]),label=revision+'-'+harnessHash();
  const definition=missionDefinitions.find(row=>row.id===mission);if(!definition){console.error('There is no mission '+mission);process.exit(2);}
  const way=definition.nodes[step]&&wayTo(definition,step);
  if(!way){console.error(`${mission} has no step “${step}”${definition.nodes[step]?' that can be reached':''}. Its steps: ${Object.entries(definition.nodes).map(([id,node])=>`${id} (${node.title})`).join(', ')}.`);process.exit(2);}
  const here=join(folder,mission,'scenes',step),out=join(here,'flights'),pasts=join(folder,mission,'scenes/.past');mkdirSync(out,{recursive:true});mkdirSync(pasts,{recursive:true});
  clearOld(folder);
  const saves=new Map(),saveOf=async character=>{
    if(saves.has(character))return saves.get(character);
    // The whole review of this version has made the same save already.
    const kept=join(folder,mission,'flights',`${label}.${character}.gz`),save=existsSync(kept)?kept:join(pasts,`${label}.${character}.gz`);
    const found=await pastSave(save,{character,to:mission,label})?save:null;saves.set(character,found);return found;};
  const name=row=>[row.past,row.player,row.seed,row.scene.from?'put':'',count>1?count+'-steps':'','json'].filter(Boolean).join('.');
  const jobOf=async({past,seed,from},player)=>{const save=await saveOf(past);if(!save)return null;const job={mission,past,player,seed,label,name:past,save,scene:{step,count,...(from&&{from})}};return {...job,out:join(out,name(job))};};
  const fly=async rows=>{const wanted=rows.filter(job=>read(job.out)?.label!==label);await flyAll(wanted.map(job=>['tools/playtest/mission-run.mjs',job]),jobs);return rows.map(job=>read(job.out)).filter(run=>run?.label===label);};
  // The first pilot who gets there. Each has another past, so another way may be open to him. At last without flying at all.
  const starts=[{past:'order',seed:1},{past:'order',seed:2},{past:'ambition',seed:1},{past:'mixed',seed:1},...['order','ambition','mixed'].map(past=>({past,seed:1,from:step}))],failed=[];let start=null,first=null;
  for(const row of starts){const job=await jobOf(row,'fighter');if(!job){failed.push(`${row.past}: never offered this mission`);continue;}
    const [run]=await fly([job]);if(run?.steps){start=row;first=run;break;}failed.push(`${row.past}, try ${row.seed}${row.from?', without flying':''}: ${run?.why??'the flight left no result'}`);}
  const title=`${definition.title}, only “${definition.nodes[step].title}” (${mission} --scene ${step}${count>1?' --scenes '+count:''}, version ${definition.version})`;
  if(!start){const text=[NO_REVIEW,title+': NOT REACHED',...(way.given.length?['  Set for it: '+way.given.map(sayGiven).join('; ')+'.']:[]),...failed.map(row=>'  '+row)].join('\n')+'\n';console.log(text);writeFileSync(join(here,'scene.txt'),text);process.exit(1);}
  // A pilot who lost the step gets a second try with another hand; then those who do not play as they should.
  const others=[...(first.status==='scene lost'?[await jobOf({...start,seed:start.seed+10},'fighter')]:[]),...(isFlown(definition.nodes[step])||count>1?await Promise.all(['pauser','follower','idle'].map(player=>jobOf(start,player))):[])];
  const flown=[first,...await fly(others)].filter(run=>run.steps),choice=chosen(flown),runs=choice.used,steps=[...new Set(runs.flatMap(run=>run.steps.map(row=>row.node)))];
  const log=ownerFlights(definition),given={definition,definitions:missionDefinitions,runs,log:log.rows,limits,waivers,cardOf:id=>readCard(root,missionDefinitions.find(row=>row.id===id))?.block??null};
  const rules=onlySteps(applyRules(given),steps,definition),crashed=crashesOf(flown),blocks=rules.reduce((sum,rule)=>sum+rule.blocks.length,0)+crashed.length;
  const lines=[NO_REVIEW,`${title}: ${headline(rules,crashed)}`,...sayHow(first.scene,first,definition),...failed.map(row=>'  Before that, not reached: '+row),
    `  Flown: ${flown.map(run=>`${run.name} ${run.player} ${run.status} ${run.seconds} s`).join('; ')}. Steps: ${steps.join(', ')}.`,...linesOfFlights(choice),...linesOf(rules,crashed)];
  console.log(lines.join('\n')+'\n');writeFileSync(join(here,'scene.txt'),lines.join('\n')+'\n');
  writeFileSync(join(here,'scene.json'),JSON.stringify({mission,scene:step,count,version:definition.version,label,passesTheGate:false,blocks,reached:first.scene,flights:runs.map(run=>({name:run.name,player:run.player,status:run.status,seconds:run.seconds,done:run.done})),rules}));
  process.exit(blocks?1:0);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
