// Which logged fights fit the pilot and which only judge it. Run once: node tools/playtest/parity/split.mjs --freeze  writes split.json, which is read from then on.
// The rule. A session is every line of the log with less than GAP hours to the next one, whatever ship was flown, and it stays whole.
// Usable dogfights count, at most EACH of the same ship against the same enemies in a session. Hulls with fewer than LEAST of them go to fitting,
// but not from a held-out session: those few belong to neither part.
// The sessions are taken in the order of the hash of their first line's time. One is held out when it has a counted hull and leaves
// every counted hull in it at or under SHARE of that hull's fights; all others fit the pilot.
// A session after `last` is in neither part until `later` in split.json names it, before anybody reads a fight in it. There whole missions are held
// out: those whose hash (session and mission, SHA-1 as a share of its range) is under SHARE. Everything else in it fits the pilot.
// 24 December: 3.1 had been read already, so it could only fit.
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

export const GAP=4,EACH=2,LEAST=10,SHARE=.4;
const FILE=new URL('split.json',import.meta.url);
/** The hash of the session each line is in, by the line's time. */
export function sessionsOf(times){
  const of=new Map();let last=-Infinity,name;
  for(const time of [...times].sort()){const at=Date.parse(time);if(at-last>GAP*3600e3)name=createHash('sha1').update(time).digest('hex').slice(0,10);last=at;of.set(time,name);}
  return of;
}
/** The held-out sessions among `rows` ({session,hull}). */
export function divide(rows){
  const count=(list,key)=>list.reduce((sum,row)=>sum.set(row[key],(sum.get(row[key])??0)+1),new Map());
  const hulls=new Map([...count(rows,'hull')].filter(([,n])=>n>=LEAST)),held=new Map(),out=[];
  for(const session of [...new Set(rows.map(row=>row.session))].sort()){
    const here=[...count(rows.filter(row=>row.session===session&&hulls.has(row.hull)),'hull')];
    if(!here.length||here.some(([hull,n])=>(held.get(hull)??0)+n>Math.ceil(SHARE*hulls.get(hull))))continue;
    for(const [hull,n] of here)held.set(hull,(held.get(hull)??0)+n);out.push(session);
  }
  return {counted:[...hulls.keys()],held:out};
}
/** 'fit', 'held' or null (neither) for a session: the same answer for every row of it, whatever it is used for. */
export const partOf=(session,time,mission='none')=>!frozen?null:time>frozen.last?(frozen.later?.[session]?frozen.later[session].held.includes(mission)?'held':'fit':null):frozen.held.includes(session)?'held':'fit';
export const frozen=existsSync(FILE)?JSON.parse(readFileSync(FILE,'utf8')):null;
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]&&process.argv.includes('--freeze')){
  if(frozen){console.log('split.json is there already; it is not made again.');process.exit(1);}
  import('./fights.mjs').then(({usable})=>{ // it reads this file, so not awaited
  const rows=usable(),{counted,held}=divide(rows),last=rows.map(row=>row.time).sort().at(-1);
  writeFileSync(FILE,JSON.stringify({about:'Frozen by split.mjs, where the rule is written. Fights after `last` belong to neither part.',gap:GAP,each:EACH,least:LEAST,share:SHARE,last,counted,held},null,1)+'\n');
  for(const hull of new Set(rows.map(row=>row.hull))){const all=rows.filter(row=>row.hull===hull);console.log(hull,'fit',all.filter(row=>!held.includes(row.session)||!counted.includes(hull)).length,'held',all.filter(row=>held.includes(row.session)&&counted.includes(hull)).length);}
  });
}
