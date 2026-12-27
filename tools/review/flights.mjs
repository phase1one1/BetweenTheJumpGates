// What the review of a mission (review.mjs) and of a single scene (scene-review.mjs) share: flying with the test pilots, a few at a time, the
// saves of their past, which flights count, and the rules' findings as lines of text.
import {spawn} from 'node:child_process';
import {existsSync,readFileSync} from 'node:fs';
import {verdictOf} from '../playtest/verdict.mjs';
import {pool} from '../playtest/shared.mjs';
import {root} from './places.mjs';

const children=new Set();for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{for(const child of children)child.kill('SIGKILL');process.exit(130);});
export const node=(file,job)=>new Promise(done=>{const child=spawn(process.execPath,[file,JSON.stringify(job)],{cwd:root,stdio:['ignore','ignore','inherit']});children.add(child);child.on('exit',code=>{children.delete(child);done(code??1);});});
/** How many flights at once: what --jobs says, 8 at most, and 2 when it says nothing sensible. */
export const atOnce=jobs=>Math.min(8,Math.max(1,Math.floor(jobs)||2));
/** Runs [program, job] rows, `most` at once. Stops everything when a flight says that the harness was edited. */
export const flyAll=(rows,most)=>pool(rows,atOnce(most),async row=>{if(await node(...row)===3){console.error('Stopped: the harness was edited.');process.exit(3);}});
export const read=file=>{try{return JSON.parse(readFileSync(file,'utf8'));}catch{return null;}};
/** Makes the save of a character who has done what comes before a mission, unless it is there. False when that character is never offered it. */
export async function pastSave(save,{character,to,label}){
  if(!existsSync(save))await node('tools/playtest/past-run.mjs',{past:character,to,saveTo:save,story:save.replace('.gz','.story'),label});
  return existsSync(save);
}
/** A flight that broke off on an error says nothing about the rest of the mission, whatever the rules make of it. */
export const crashesOf=runs=>[...new Set(runs.filter(run=>run.stopped).map(run=>`${run.name} ${run.player} at ${run.seconds} s: ${run.stopped.slice(0,300)}`))];
/** Which flights the rules may read. Each flight is judged with the others beside it (tools/playtest/verdict.mjs). Flights with one `job.group` are the
 * same flight with other seeds: the usable ones count. Where a group has none, another group of the same player speaks for it. Only when no pilot of
 * that kind made a usable flight are the bad ones read all the same, and `resting` says so.
 * {used, thrown: [{run,verdict}], resting: [{run,verdict}], judged: [{run,verdict}]} */
export function chosen(runs){
  const judged=runs.map(run=>({run,verdict:verdictOf(run,runs)})),kindOf=({run})=>run.player,groupOf=({run})=>run.job?.group??[run.past,run.player,run.name].join('|');
  const good=new Set(judged.filter(row=>row.verdict.usable).map(kindOf)),fine=new Set(judged.filter(row=>row.verdict.usable).map(groupOf));
  const resting=judged.filter(row=>!row.verdict.usable&&!row.run.stopped&&!good.has(kindOf(row))&&!fine.has(groupOf(row)));
  return {judged,resting,used:judged.filter(row=>row.verdict.usable||resting.includes(row)).map(row=>row.run),thrown:judged.filter(row=>!row.verdict.usable&&!resting.includes(row))};
}
const nameOf=run=>`${run.name} ${run.player}${run.seed>1&&!/ seed /.test(run.name)?' seed '+run.seed:''}`;
/** What came of the choice, as lines of text. `missing`: [{id,title,why}] of the steps nobody reached. */
export function linesOfFlights({judged,thrown,resting},missing=[]){
  const lost=judged.filter(({verdict})=>verdict.fault);
  return [...thrown.map(({run,verdict})=>`  Thrown out, not read by the rules: ${nameOf(run)}: ${verdict.why}.`),
    ...[...new Set(judged.flatMap(({run})=>run.start?.solved??[]))].map(text=>`  Set before the flights: ${text}.`),
    ...resting.map(({run,verdict})=>`  No usable flight of this kind, so the rules read a bad one: ${nameOf(run)}: ${verdict.why}.`),
    ...lost.map(({run,verdict})=>`  ${verdict.fault==='not known'?'Fault not known':verdict.ordered?'The pilot’s fault, by order':verdict.fault==='pilot'?'The pilot’s fault':verdict.shared?'The mission’s fault, or beyond every test pilot':'The mission’s fault'}: ${nameOf(run)} (${run.status}): ${verdict.reason}.`),
    ...missing.map(row=>`  Not reached, no verdict: “${row.title}” (${row.id}): ${row.why}.`)];
}
/** What the first line says. Findings that may not block are named there: that nothing blocks a mission is not that nothing is wrong with it. */
export function headline(rules,crashed,missing=0){
  const count=of=>rules.reduce((sum,rule)=>sum+(of(rule)?.length??0),0),blocks=count(rule=>rule.blocks)+crashed.length,doubted=count(rule=>rule.doubted);
  return `${blocks?blocks+' BLOCK'+(blocks>1?'S':''):'nothing blocks it'+(missing?' in the steps that were reached':'')}${doubted?`. ${doubted} finding${doubted>1?'s':''}, from rules that are not trusted to block (tools/review/ledger)`:''}`;
}
/** `missing`: how many steps nobody reached. Nothing is called clear for those, nor where a rule left a note. */
export function linesOf(rules,crashed,missing=0){
  const lines=crashed.map(row=>'  BLOCK  A flight crashed. '+row);
  for(const rule of rules){
    lines.push(`  ${rule.title}: ${rule.blocks.length?rule.blocks.length+' blocked':rule.notes.length||rule.waived?.length?'nothing blocked, and something to read below':rule.chances?missing?`clear in the steps that were reached, no verdict on ${missing}`:'clear':'nothing to look at'} (${rule.chances} looked at)`);
    for(const row of rule.blocks)lines.push('    BLOCK  '+row.saw);for(const row of rule.waived??[])lines.push(`    WAIVED ${row.saw} The owner: “${row.words}”`);for(const row of rule.notes)lines.push('    note   '+row);
  }
  return lines;
}
