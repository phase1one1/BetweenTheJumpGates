// Prints what agency.mjs finds in a folder of results: single missions, or a folder of campaigns (one folder for each character).
import {existsSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {contradictions,review} from './agency.mjs';
import {totals} from './activity.mjs';
import {trustNote} from './trust.mjs';
const folder=process.argv[2],read=file=>JSON.parse(readFileSync(file,'utf8')),campaigns=readdirSync(folder,{withFileTypes:true}).filter(row=>row.isDirectory()&&existsSync(join(folder,row.name,'state.json'))).map(row=>({name:row.name,...read(join(folder,row.name,'state.json'))}));
const stories=campaigns.map(({name,done})=>({name,runs:done.filter(row=>row.result).map(row=>read(join(folder,row.name??name,row.result)))}));
const runs=stories.length?stories.flatMap(row=>row.runs):readdirSync(folder).filter(name=>name.endsWith('.json')).map(name=>read(join(folder,name))).filter(row=>row.mission&&row.steps);
const lines=[],time=seconds=>`${Math.floor(seconds/60)}:${String(Math.round(seconds%60)).padStart(2,'0')}`;
// A campaign first tells its story: a line for each mission, with what the pilot did there.
for(const {name,done,over} of campaigns){
  lines.push(`The campaign of “${name}”: ${done.length} missions, ${done.filter(row=>row.how==='flown').length} flown${over?', to its end':', not finished yet'}.`);
  for(const [i,row] of done.entries()){const run=row.result&&read(join(folder,name,row.result));
    lines.push(`  ${i+1}. ${row.mission}: ${row.how}${run?`, ${run.status} in ${time(run.seconds)}, shot down ${run.deaths} times. ${totals(run.hands).filter(one=>one.seconds>=10).map(one=>`${one.what} ${time(one.seconds)}`).join(', ')}. Longest ride ${time(Math.max(0,...run.hands.filter(one=>one.what==='rides').map(one=>one.seconds)))}, longest quiet stretch in normal flight ${Math.round(run.quietLongest)} s.`:'.'}`);}
  lines.push('');
}
lines.push(`Findings from ${runs.length} flown missions.`);
for(const row of review(runs)){lines.push('',`${row.title}: ${row.chances?row.findings.length+' findings in '+row.chances+' chances':'not evaluated, no run gave it a chance'}.`);for(const one of row.findings)lines.push(`  ${one.mission} (${one.run}): ${one.saw}`);}
for(const {name,runs} of stories){const {chances,found}=contradictions(runs);lines.push('',`The story of “${name}” agrees with itself: ${found.length} findings in ${chances} chances.`);for(const one of found)lines.push(`  ${one.read?'To read: ':''}${one.check}, ${one.mission}: ${one.saw}`);}
lines.push('',trustNote());
console.log(lines.join('\n'));writeFileSync(join(folder,'agency.txt'),lines.join('\n')+'\n');
