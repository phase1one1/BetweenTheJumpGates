// Does the harness find what the owner found? node scripts/playtest.mjs prove [case,case]
// The exam of the review (tools/review/exam) plays the same cases.
// Each case plays the revision that still had the defect, where the check must speak, and this tree, where it must stay silent.
// A revision is a throwaway copy in the Linux temp folder with this harness laid over it. Nothing in the repository changes.
import {spawnSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {review} from './agency.mjs';
import {copyOf,root} from './revisions.mjs';

const session=(player,seconds,...seeds)=>seeds.map(seed=>['tools/playtest/run-session.mjs',out=>JSON.stringify({player,seed,seconds,out})]);
const ports=[['tools/playtest/port-situations.mjs',out=>out,()=>'station']],content=[['tools/playtest/content-rules.mjs',out=>out]];
const mission=(id,player,route,...seeds)=>seeds.map(seed=>['tools/playtest/mission-run.mjs',out=>JSON.stringify({mission:id,player,seed,route,out})]);
const DOSSIER=['Take the food and the terms','Leave for Babylon 5','Carry the dossier off-station','Hide them aboard and run for the gate'];
/** broken: the revision with the defect. saw: what the finding must say. No `broken` means the defect is still in this tree.
 * fixed: a revision with the fix, for as long as this tree does not have it. */
export const cases=[
  {id:'1',says:'“marker disappears halfway there”',broken:'ee7e099a',run:session('battler',1100,2,3,4),check:'mark-stays'},
  {id:'2',says:'“no ships until 4 km”',broken:'ee7e099a',run:session('passenger',900,2,3,4),check:'battle-seen'},
  {id:'3',says:'“salvage locker is full” on a purchase the port offered',broken:'8594c4a1',run:ports,check:'offer-holds',saw:/ship locker is full/},
  {id:'4',says:'a clock that promises flight time and runs in port',broken:'871d67d1',run:content,check:'clock-words'},
  {id:'12',says:'the trading post stops working on goods nobody buys back',broken:'d07d15f7',fixed:'4d72070a',run:[[ports[0][0],out=>out]],check:'no-errors',saw:/toLocaleString/},
  {id:'13',says:'a sealed container’s Confirm refused because the locker is full',broken:'d07d15f7',fixed:'4d72070a',run:ports,check:'offer-holds',saw:/“Confirm · \d+ cr” could be pressed.*locker needs/},
  {id:'11',says:'“will remember” and nobody does',run:content,check:'promise-kept'},
  // Found by the reviewers of the mission report (docs/reviews/mission-report-20261224.md, rows 6, 7 and 11, and 5.4), mended since.
  {id:'14',says:'farewell pages that can never play (Coriana, Rusk)',broken:'1d945cf9',run:content,check:'payoff-dead',saw:/Coriana|Rusk/},
  {id:'15',says:'the kept copy is said to pay later and never does',broken:'1d945cf9',run:content,check:'money-promised',saw:/ch1-chrysalis/},
  {id:'16',says:'sixteen screens with one button at the end',broken:'1d945cf9',run:mission('ch5-fall','fighter',[],1),check:'one-button'},
  {id:'18',says:'an escort that is won without firing a shot (the owner’s rule)',broken:'1d945cf9',run:mission('side-body','follower',[],1),check:'silent-escort'},
];

/** Plays the case's runs one after another in the game in `cwd`, and adds them up: {chances, found, failed}. The results are written to `scratch`. */
export function play(row,cwd,name,scratch){
  const total={chances:0,found:[]};
  for(const run of row.run){const one=playOne(row,run,cwd,name,scratch);total.chances+=one.chances;total.found.push(...one.found);total.failed??=one.failed;}
  return total;
}
function playOne(row,[file,...rest],cwd,name,scratch){
  const out=join(scratch,`${name}-${row.id}.json`);
  rmSync(out,{force:true});
  const run=spawnSync(process.execPath,[file,...rest.map(argument=>argument(out))],{cwd,stdio:['ignore','ignore','pipe'],encoding:'utf8'});
  if(!existsSync(out))return {chances:0,found:[],failed:run.stderr.trim().split('\n').slice(-3).join(' ').slice(0,300)};
  const result=JSON.parse(readFileSync(out,'utf8')),check=[...(result.checks??[]),...(result.steps?review([result]):[])].find(item=>item.id===row.check);
  const found=(check?.findings??result.findings.filter(item=>item.check===row.check)).filter(item=>!row.saw||row.saw.test(item.saw));
  return {chances:check?.chances??result.tally.buttons,found};
}
function main(){
const scratch='/tmp/b5-prove',copy=revision=>copyOf(revision,scratch);mkdirSync(scratch,{recursive:true});
const only=process.argv[2]?.split(',');let bad=0;
for(const row of cases.filter(row=>!only||only.includes(row.id))){
  const before=play(row,row.broken?copy(row.broken):root,row.broken??'here',scratch),after=row.broken?play(row,row.fixed?copy(row.fixed):root,row.fixed??'here',scratch):null;
  // Silence without a chance proves nothing.
  const good=before.found.length>0&&(!after||after.chances>0&&!after.found.length);if(!good)bad++;
  console.log(`${good?'proved':'NOT PROVED'}  ${row.id}: ${row.says}\n   ${row.broken??'this tree'}: ${before.found.length} of ${before.chances}. ${before.found[0]?.saw??before.failed??''}`+(after?`\n   ${row.fixed??'this tree'}: ${after.found.length} of ${after.chances}. ${after.found[0]?.saw??after.failed??''}`:''));
}
rmSync(scratch,{recursive:true,force:true});
process.exit(bad?1:0);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main();
