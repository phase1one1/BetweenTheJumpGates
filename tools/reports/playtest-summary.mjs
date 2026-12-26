// Prints a compact per-mission table from a playtest log (logs/playtest/<save>.jsonl, written by the host).
//   node tools/reports/playtest-summary.mjs [file ...]    (default: every file in logs/playtest)
// Per mission: runs, success/failure/timeout/abandoned counts, longest join, worst ward stall, worst dead air, then the problem nodes.
import {readFileSync,readdirSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {aggregateCombat} from '../balance/lib/combat-log.mjs';

const root=fileURLToPath(new URL('../..',import.meta.url)),dir=join(root,'logs','playtest');
const files=process.argv.slice(2).length?process.argv.slice(2):existsSync(dir)?readdirSync(dir).filter(name=>name.endsWith('.jsonl')).map(name=>join(dir,name)):[];
if(!files.length){console.log('No playtest logs found in '+dir);process.exit(0);}
const missions=new Map(),combat=[],sessions=[];let runs=0,bad=0;
for(const file of files)for(const text of readFileSync(file,'utf8').split('\n')){
  if(!text.trim())continue;
  let line;try{line=JSON.parse(text);}catch{bad++;continue;}
  if(line.kind==='session'){sessions.push(line);continue;}// what a pilot's time is made of (apps/server/session-lines.mjs)
  if(line.kind==='combat'){combat.push(line);continue;}// combat telemetry lines are summarized below
  if(line.kind)continue;// hail reactions and any later kind: not a mission run
  runs++;
  const row=missions.get(line.missionId)??{runs:0,success:0,failure:0,timeout:0,abandoned:0,join:0,stall:0,air:0,problems:[]};missions.set(line.missionId,row);
  row.runs++;row[line.outcome==='success'||line.outcome==='failure'?line.outcome:'abandoned']++;
  for(const node of line.nodes??[]){
    if(node.outcome==='timeout')row.timeout++;
    row.join=Math.max(row.join,node.joinSeconds??0);row.stall=Math.max(row.stall,node.worstStall??0);row.air=Math.max(row.air,node.deadAirSeconds??0);
    const flags=[];
    if((node.worstStall??0)>20)flags.push('stall '+node.worstStall+'s');
    if((node.joinSeconds??0)>60)flags.push('join '+node.joinSeconds+'s');
    if((node.deadAirSeconds??0)>=30)flags.push('dead air '+node.deadAirSeconds+'s');
    if(node.outcome==='failure'||node.outcome==='timeout')flags.push(node.outcome+(node.distanceToObjective!=null?' '+node.distanceToObjective+'m out':''));
    if(node.unmarked)flags.push('unmarked');
    if(flags.length)row.problems.push((line.time??'').slice(0,16)+' '+node.nodeId+': '+flags.join(', '));
  }
}
const pad=(value,width)=>String(value).padEnd(width);
console.log('playtest log: '+runs+' runs from '+files.length+' file(s)'+(bad?', '+bad+' unreadable lines':''));
console.log([pad('mission',38),'runs','ok','fail','tmout','aband','join','stall','air'].join('  '));
const sorted=[...missions].sort((a,b)=>(b[1].stall+b[1].air+b[1].join+b[1].failure*100+b[1].timeout*100)-(a[1].stall+a[1].air+a[1].join+a[1].failure*100+a[1].timeout*100));
for(const [id,row] of sorted)console.log([pad(id.slice(0,38),38),pad(row.runs,4),pad(row.success,2),pad(row.failure,4),pad(row.timeout,5),pad(row.abandoned,5),pad(row.join,4),pad(row.stall,5),pad(row.air,3)].join('  '));
const problems=sorted.filter(([,row])=>row.problems.length);
if(problems.length)console.log('\nProblem nodes (stall >20 s, join >60 s, dead air >=30 s, failure, timeout, unmarked):');
for(const [id,row] of problems)for(const problem of row.problems.slice(-5))console.log('  '+id+'  '+problem);
if(combat.length){
  const total=aggregateCombat(combat),percent=value=>value===null||value===undefined?'n/a':Math.round(value*100)+'%';
  console.log('\ncombat: '+total.fights+' fights, mean '+(total.meanSeconds??0).toFixed(1)+' s, '+total.kills+' kills, '+total.deaths+' deaths'+(total.deaths?' ('+Object.entries(total.causes).map(([k,v])=>k+' '+v).join(', ')+')':''));
  console.log([pad('weapon',22),'shots','hits','hit rate','damage'].join('  '));
  for(const [id,row] of Object.entries(total.weapons).sort((a,b)=>b[1].damage-a[1].damage))console.log([pad(id.slice(0,22),22),pad(row.fired+(row.unit==='tick'?' ticks':''),5),pad(row.hit,4),pad(percent(row.hitRate),8),Math.round(row.damage)].join('  '));
  console.log('locks: '+total.locks.completions+' of '+total.locks.attempts+' attempts completed ('+percent(total.locks.rate)+'); missiles: '+total.missiles.fired+' fired, '+total.missiles.hit+' hit, '+total.missiles.expired+' expired, '+total.missiles.lost+' shot down or lost');
  if(total.reactor)console.log('reactor share (mean over fights): engines '+percent(total.reactor.engines)+', defences '+percent(total.reactor.defenses)+', weapons '+percent(total.reactor.weapons));
  if(total.movement)console.log('movement ('+total.movement.fights+' fights): mean speed '+Math.round(total.movement.meanSpeed)+', closest approach '+(total.movement.meanMinRange===null?'n/a':Math.round(total.movement.meanMinRange))+', overdrive '+Math.round(total.movement.overdriveSeconds)+' s, drift '+Math.round(total.movement.driftSeconds)+' s, strafe '+Math.round(total.movement.strafeSeconds)+' s; mean lowest health '+(total.healthPath?Math.round(total.healthPath.meanHealthMin*100)+'%':'n/a'));
  const hurt=Object.entries(total.taken).sort((a,b)=>b[1]-a[1]).slice(0,4).map(([k,v])=>k+' '+Math.round(v));
  if(hurt.length)console.log('damage taken, top sources: '+hurt.join(', '));
}
if(sessions.length){
  const sum=name=>sessions.reduce((total,line)=>total+(line[name]??0),0),hours=sum('seconds')/3600,rate=name=>(sum(name)/(hours||1)).toFixed(1);
  console.log('\nsessions: '+hours.toFixed(1)+' h of play, '+Math.round(100*sum('docked')/(sum('seconds')||1))+'% docked. An hour: '+['callsShown','callsAnswered','battlesMarked','battlesFollowed','courses','jumps','visits','refused','deaths'].map(name=>name+' '+rate(name)).join(', '));
}
