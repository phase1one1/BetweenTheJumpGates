// Applies the rules again to flights already made, without flying: after a change to a rule, or for the table of trips by chapter. Of each mission it
// reads the flights of the newest label only: those that one game and one harness made.
//   node tools/review/again.mjs [missionId,…]     (Linux Node)
import {existsSync,readFileSync,readdirSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {readCard} from '../reports/storyboard/card.mjs';
import {ownerFlights} from './owner-log.mjs';
import {chosen} from './flights.mjs';
import {folderOf,root} from './places.mjs';
import {applyRules} from './ledger.mjs';
import limits from './limits.json' with {type:'json'};
import waivers from './waivers.json' with {type:'json'};
const only=process.argv[2]?.split(','),table=new Map(),travel=[];
for(const definition of missionDefinitions.filter(row=>only?only.includes(row.id):true)){
  const folder=join(folderOf(definition.id),'flights');if(!existsSync(folder))continue;
  const files=readdirSync(folder).filter(name=>name.endsWith('.json')).map(name=>join(folder,name)).sort((a,b)=>statSync(a).mtimeMs-statSync(b).mtimeMs);
  const all=files.map(file=>JSON.parse(readFileSync(file,'utf8'))).filter(run=>run.steps&&run.version===definition.version),label=all.at(-1)?.label,runs=all.filter(run=>run.label===label);if(!runs.length)continue;
  const rules=applyRules({definition,definitions:missionDefinitions,runs:chosen(runs).used,log:ownerFlights(definition).rows,limits,waivers,cardOf:id=>readCard(root,missionDefinitions.find(row=>row.id===id))?.block??null});
  travel.push(...rules[0].rows.map(row=>({seconds:row.travel??0,what:definition.id+' “'+row.title+'”'})));
  const chapter=definition.chapter??'none',counts=table.get(chapter)??table.set(chapter,{missions:0}).get(chapter);counts.missions++;
  console.log(`\n${definition.id} (chapter ${chapter}; ${label}; ${runs.map(run=>`${run.past} ${run.player} ${run.status}`).join(', ')})`);
  for(const rule of rules){counts[rule.id]=(counts[rule.id]??0)+rule.blocks.length;for(const row of rule.blocks)console.log(`  ${rule.id}: ${row.saw}`);}
}
console.log('\nBlocks by chapter');for(const [chapter,counts] of table)console.log(chapter,JSON.stringify(counts));
travel.sort((a,b)=>b.seconds-a.seconds);console.log('\nLongest travel in one step:',travel.slice(0,8).map(row=>`${row.what} ${row.seconds} s`).join('; '),'· half of the steps under',travel[travel.length>>1]?.seconds,'s, 95 in 100 under',travel[Math.floor(travel.length*.05)]?.seconds,'s');
