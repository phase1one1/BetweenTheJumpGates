// What the review of a mission (review.mjs) and of a single scene (scene-review.mjs) share: flying with the test pilots, two at a time, the
// saves of their past, and the rules' findings as lines of text.
import {spawn} from 'node:child_process';
import {existsSync,readFileSync} from 'node:fs';
import {root} from './places.mjs';

const children=new Set();for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{for(const child of children)child.kill('SIGKILL');process.exit(130);});
export const node=(file,job)=>new Promise(done=>{const child=spawn(process.execPath,[file,JSON.stringify(job)],{cwd:root,stdio:['ignore','ignore','inherit']});children.add(child);child.on('exit',code=>{children.delete(child);done(code??1);});});
export async function pool(rows,most){const next=async()=>{for(let row;(row=rows.shift());)if(await node(...row)===3){console.error('Stopped: the harness was edited.');process.exit(3);}};await Promise.all(Array.from({length:Math.min(2,most)},next));}
export const read=file=>{try{return JSON.parse(readFileSync(file,'utf8'));}catch{return null;}};
/** Makes the save of a character who has done what comes before a mission, unless it is there. False when that character is never offered it. */
export async function pastSave(save,{character,to,label}){
  if(!existsSync(save))await node('tools/playtest/past-run.mjs',{past:character,to,saveTo:save,story:save.replace('.gz','.story'),label});
  return existsSync(save);
}
/** A flight that broke off on an error says nothing about the rest of the mission, whatever the rules make of it. */
export const crashesOf=runs=>[...new Set(runs.filter(run=>run.stopped).map(run=>`${run.name} ${run.player} at ${run.seconds} s: ${run.stopped.slice(0,300)}`))];
export function linesOf(rules,crashed){
  const lines=crashed.map(row=>'  BLOCK  A flight crashed. '+row);
  for(const rule of rules){
    lines.push(`  ${rule.title}: ${rule.blocks.length?rule.blocks.length+' blocked':rule.chances?'clear':'nothing to look at'} (${rule.chances} looked at)`);
    for(const row of rule.blocks)lines.push('    BLOCK  '+row.saw);for(const row of rule.waived??[])lines.push(`    WAIVED ${row.saw} The owner: “${row.words}”`);for(const row of rule.notes)lines.push('    note   '+row);
  }
  return lines;
}
