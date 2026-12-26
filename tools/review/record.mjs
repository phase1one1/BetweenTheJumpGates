// Flies a mission once more for the cold readers, no faster than the owner flew it, and writes down everything the client was sent.
//   node tools/review/record.mjs <missionId> [step [count]]     (Linux Node; through packet.mjs, after review.mjs has flown the mission)
//     With a step: only that scene, from the flights of scene-review.mjs, in <id>/scenes/<step>/.
// Writes <id>/recording/ (for the client) and <id>/for-the-judge/ (what each step is meant to be, and how long it took).
import {spawnSync} from 'node:child_process';
import {copyFileSync,existsSync,mkdirSync,readFileSync,readdirSync,renameSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {isFlown,lineOf} from '../playtest/mechanics.mjs';
import {readCard} from '../reports/storyboard/card.mjs';
import {ownerFlights} from './owner-log.mjs';
import {paceFor,pilotsOwn,slower} from './pace.mjs';
import {folderOf,root} from './places.mjs';

const [,,id,scene,count=1]=process.argv,folder=folderOf(id,scene),definition=missionDefinitions.find(row=>row.id===id);
if(!definition){console.error('There is no mission '+id);process.exit(2);}
const from=join(folder,'flights'),runs=existsSync(from)?readdirSync(from).filter(name=>name.endsWith('.json')).map(name=>JSON.parse(readFileSync(join(from,name),'utf8'))).filter(run=>run.steps&&run.player==='fighter'&&run.version===definition.version&&(run.scene?.count??1)===+count):[];
// The flights that got furthest: those that were won, then those that saw most steps. Between equals, the pilot who keeps to his orders.
const won=run=>run.status==='success'||run.status==='scene over',rank=run=>(won(run)?1000:0)+new Set(run.steps.map(step=>step.node)).size*10-run.deaths+(run.past==='order'?1:0)-(run.job.letFail?500:0),best=runs.sort((a,b)=>rank(b)-rank(a))[0];
if(!best){console.error('No flight of this version to go by. Run the review without --packet first.');process.exit(1);}
const log=ownerFlights(definition).rows,owner={};for(const node of log.flatMap(run=>run.nodes))if(node.seconds>0)owner[node.nodeId]=Math.max(owner[node.nodeId]??0,node.seconds);
const judge=join(folder,'for-the-judge');mkdirSync(judge,{recursive:true});
const fly=(job,more,name)=>{const file=join(folder,name+'.json'),flight=spawnSync(process.execPath,['tools/playtest/mission-run.mjs',JSON.stringify({...job,label:undefined,player:'reader',out:file,...more})],{cwd:root,stdio:['ignore','inherit','inherit']});if(flight.status)process.exit(flight.status);const run=JSON.parse(readFileSync(file,'utf8'));if(!run.steps){console.error(`The scene was not reached: ${run.why}`);process.exit(1);}return run;};
// How far a flight is from the owner's: seconds too quick count double, because a reader who is shown less than the owner saw misses what he saw.
const flownBy=run=>new Set(run.steps.map(step=>step.node)),total=Object.entries(owner).filter(([node])=>!scene||flownBy(best).has(node)).reduce((sum,[,seconds])=>sum+seconds,0),off=run=>(won(run)?0:1e6)-run.steps.length+run.steps.reduce((sum,step,i)=>{const wanted=owner[step.node];if(!wanted)return sum;const took=(run.steps[i+1]?.at??run.seconds)-step.at;return sum+(took<wanted?2*(wanted-took):took-wanted);},0);
// The pace comes from the automatic flight, and after each recording from that one: where a step was still too quick, the pilot flies
// slowly for the rest of the owner's time (he never stops for it: that would look like a mission in which nothing happens). The first flight that is won and close to the owner's will do; otherwise the closest of four. A pilot who loses hands over to another.
let run=null,before=null;const tries=[best,...runs.filter(row=>row.past!==best.past&&won(row)&&!row.job.letFail).filter((row,i,all)=>all.findIndex(one=>one.past===row.past)===i)];
for(let i=0,who=0,pace=log.length?paceFor(best,owner):{};i<4;i++){
  const place=join(folder,'recording-'+i),made=fly(tries[who%tries.length].job,{pace,record:place},'recorded-'+i);
  if(!run||off(made)<off(run)){rmSync(join(folder,'recording'),{recursive:true,force:true});renameSync(place,join(folder,'recording'));run=made;}else rmSync(place,{recursive:true,force:true});
  if(off(run)<Math.max(60,total*.2)||before&&made.status===before.status&&made.seconds===before.seconds)break; // close enough, or it can go no slower
  before=made;
  if(!won(made))who++;
  if(log.length)pace=slower(pace,made,owner);
}
// The recording of a scene holds a few seconds more at the start: its times are those on the pictures.
const lead=run.scene?.lead??0,end=index=>run.steps[index+1]?.at??run.seconds,rows=run.steps.map((step,i)=>({step:step.node,title:step.title,from:step.at+lead,seconds:Math.round(end(i)-step.at),owner:owner[step.node]?Math.round(owner[step.node]):null})).filter(row=>row.step);
const whole=won(run),infoFile=join(folder,'recording/info.json');
writeFileSync(infoFile,JSON.stringify({...JSON.parse(readFileSync(infoFile,'utf8')),radio:[...(lead&&run.scene.heard?[{at:0,text:run.scene.heard}]:[]),...[...run.radio,...run.scene?.after??[]].map(row=>({...row,at:row.at+lead,...(row.until!==undefined&&{until:row.until+lead})}))]}));
if(scene){const info=JSON.parse(readFileSync(infoFile,'utf8'));writeFileSync(infoFile,JSON.stringify({...info,note:'The recording is one part of a longer mission: it begins and ends in the middle.'}));}
else if(!whole){const file=join(folder,'recording/info.json'),info=JSON.parse(readFileSync(file,'utf8'));writeFileSync(file,JSON.stringify({...info,note:'The recording ends before the end of the mission.'}));}
const lines=[`# What ${definition.title} means to be`,'','For the judge only. In the order this flight took.','',...(scene?[`Only one scene of the mission, not a review: ${run.scene.count} step(s) from “${scene}” on. The first ${lead} seconds are the end of the step before, and the last ones the beginning of the next. Set for it: ${run.scene.set.join('; ')||'nothing'}.`,'']:[]),definition.brief?'The offer: '+JSON.stringify(definition.brief):'',''];
for(const row of rows){const node=definition.nodes[row.step],{verb,consequence}=lineOf(definition,row.step);
  lines.push(`## ${row.title} (from ${Math.floor(row.from/60)}:${String(Math.floor(row.from%60)).padStart(2,'0')}, ${row.seconds} s${row.owner?`; the owner took ${row.owner} s`:''})`,'');
  lines.push(isFlown(node)?`The player: ${verb}; ${consequence}.`:'A scene with an answer.','');if(node.instruction)lines.push('Told: '+node.instruction,'');if(node.text)lines.push(String(node.text),'');}
if(!whole)lines.push('',`The recorded flight did not reach a won end (${run.status}, ${run.done}). Not shown: the steps after “${rows.at(-1)?.title}”.`);
writeFileSync(join(judge,'intended.md'),lines.join('\n')+'\n');writeFileSync(join(judge,'timing.json'),JSON.stringify(rows,null,1));
writeFileSync(join(judge,'the-pilots-own.md'),['# What was the test pilot, not the mission','','A reader may take these stretches for the mission’s. Do not count what he says about them against it without a second look at the pictures.','',...pilotsOwn({...run,hands:run.hands?.map(row=>({...row,at:row.at+lead})),log:run.log?.map(row=>({...row,at:row.at+lead}))},rows)].join('\n')+'\n');
const card=readCard(root,definition);if(card)copyFileSync(card.path,join(judge,'design-card.md'));
const quick=rows.filter(row=>row.owner&&row.seconds<row.owner*.9);
console.log(`Recorded ${id}${scene?' “'+scene+'”, a single scene':''}: ${run.status} in ${run.seconds} s (${run.name}), ${rows.length} steps.${log.length?` Steps still quicker than the owner: ${quick.map(row=>`${row.title} ${row.seconds} s against ${row.owner} s`).join('; ')||'none'}.`:' The owner’s log has no flight of this version.'}`);
