// What a change broke, over all missions or some: node scripts/playtest.mjs changes --before <revision|folder> [--after <revision|folder>] [--missions id,id|touched|all] [--hours 0.15]
// The same pilot flies each mission of both versions with the same seed and ship. Seed 1 first; the other seeds only where something differs,
// so that luck is not taken for a change. Before that, both versions are walked to the end of every mission without flying (walks.mjs, half a minute a side): every answer, what is
// said and what is paid, also where the test pilot would lose. --walk stops there. A run the system stopped (no memory) is flown once more and
// then called unknown, never broken. Prints nothing but what changed; ends with 1 when something was lost, 2 when something is not known.
// `touched`: the missions whose definition changed, and when the game's code changed too, the few that have every kind of objective between them.
import {createHash} from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {copyOf,root} from './revisions.mjs';
import {harnessHash} from './version.mjs';
import {trustNote} from './trust.mjs';

const plain=text=>String(text??'').replace(/[\d.,:]+/g,'#').replace(/\s+/g,' ').trim(),middle=list=>[...list].sort((a,b)=>a-b)[list.length>>1];
// Walks are kept, but only for the walker that made them.
const WALKER=createHash('sha1').update(readFileSync(new URL('walks.mjs',import.meta.url))).digest('hex').slice(0,6);
const REFUSED=/\b(refused?|declined|denied|not (?:allowed|permitted|available|enough)|cannot|can’t|unavailable|insufficient|no longer|closed to you)\b/i;
/** What a player had of a run, as sets of plain words: what is lost or new between two of them is a change. */
export function had(run){
  const sets={
    scene:run.steps.map(step=>step.title+(step.status==='active'?'':' ('+step.status+')')),
    mark:run.steps.flatMap(step=>(step.met??[]).map(mark=>`${plain(mark)} in “${step.title}”`)),
    button:run.choices.flatMap(choice=>choice.offered.map(label=>`“${label}”`)),
    line:(run.sent??[]).map(line=>`${line.speaker}: “${line.text.slice(0,90)}”`),
    radio:(run.radio??[]).map(line=>`“${plain(line.text).slice(0,110)}”`),
    refusal:(run.said??[]).filter(line=>REFUSED.test(line.text)&&!/^(atlas|page)/.test(line.area)).map(line=>`${line.area}: “${plain(line.text).slice(0,140)}”`),
  };
  return Object.fromEntries(Object.entries(sets).map(([kind,rows])=>[kind,new Set(rows)]));
}
const reward=run=>run.result?JSON.stringify({credits:run.result.credits,...(run.paid!==undefined&&{paid:run.paid}),...(run.gained?.length&&{licencesHeld:run.gained}),items:run.result.items?.length??0,licenses:run.result.licenses,permits:run.result.permits,reputation:run.result.reputation}):'none';
const finished=run=>run.status==='success'||run.status==='failure'||run.status==='declined';
/** Differences between the runs of one mission, seed by seed: [{broken,what}]. */
export function differences(before,after){
  const rows=[],say=(broken,what)=>rows.push({broken,what}),all=(runs,test)=>runs.every(test),some=(runs,test)=>runs.some(test);
  if(some(after,run=>run.crashed)&&!some(before,run=>run.crashed)){say(true,'the run crashes: '+after.find(run=>run.crashed).crashed);return rows;}
  if(all(before,finished)&&!all(after,finished))say(true,`no longer comes to an end: ${after.find(run=>!finished(run)).done}, last in “${after.find(run=>!finished(run)).steps.at(-1)?.title}”`);
  const won=runs=>runs.filter(run=>run.status==='success').length;
  if(won(before)===before.length&&won(after)===0)say(true,'was won with every seed and is lost with every seed');
  else if(won(before)===0&&won(after)===after.length)say(false,'was lost with every seed and is won with every seed');
  const errors=runs=>new Set(runs.flatMap(run=>run.errors??[]).map(plain)),old=errors(before);
  for(const error of errors(after))if(!old.has(error))say(true,'new error: '+error.slice(0,200));
  const was=before.map(had),now=after.map(had);
  for(const kind of ['scene','mark','button','line','radio','refusal']){
    const rowsOf=sets=>new Set(sets.flatMap(set=>[...set[kind]]));
    const lost=[...rowsOf(was)].filter(item=>all(was,set=>set[kind].has(item))&&!some(now,set=>set[kind].has(item))),fresh=[...rowsOf(now)].filter(item=>all(now,set=>set[kind].has(item))&&!some(was,set=>set[kind].has(item)));
    // As many new ones as lost ones: reworded, not taken away.
    for(const item of lost)say(kind!=='refusal'&&lost.length>fresh.length,`${kind} gone: ${item}`);
    for(const item of fresh)say(kind==='refusal'&&fresh.length>lost.length,`new ${kind}: ${item}`);
  }
  const paid=[before,after].map(runs=>new Set(runs.filter(run=>run.status==='success').map(reward)));
  if(paid[0].size&&paid[1].size&&![...paid[1]].some(row=>paid[0].has(row)))say(false,`reward: ${[...paid[0]][0]} before, ${[...paid[1]][0]} now`);
  for(const [what,of,least] of [['length in seconds',run=>run.seconds,20],['times shot down',run=>run.deaths,1],['time under attack',run=>run.threatSeconds,20],['longest quiet stretch',run=>run.quietLongest,30]]){
    const a=before.map(of),b=after.map(of),apart=Math.min(...b)>Math.max(...a)||Math.max(...b)<Math.min(...a);
    // One seed says nothing about the spread; it only asks for the others.
    if(apart&&Math.abs(middle(a)-middle(b))>=least&&(before.length>1||Math.abs(middle(a)-middle(b))>=2*least))say(false,`${what}: ${a.join(', ')} before, ${b.join(', ')} now`);
  }
  return rows;
}
const same=(a,b)=>a.digest===b.digest&&a.status===b.status&&reward(a)===reward(b)&&JSON.stringify([a.steps,a.sent,a.errors,a.radio])===JSON.stringify([b.steps,b.sent,b.errors,b.radio]);

if(process.argv[1]?.endsWith('changes.mjs')){
  const {before,after='here',missions='touched',seeds=[1,2,3],hours=24,folder,walk=false}=JSON.parse(process.argv[2]),until=Date.now()+hours*3600e3,scratch='/tmp/b5-changes';mkdirSync(scratch,{recursive:true});
  // A version is known by its files, so that a result is used again whenever the same files come back.
  const side=(source,name)=>{const cwd=source==='here'?root:copyOf(source,scratch),files=execFileSync('sh',['-c','find apps packages content -type f \\( -name "*.mjs" -o -name "*.js" -o -name "*.json" -o -name "*.html" -o -name "*.css" \\) -not -path "*/node_modules/*" -not -path "*/dist/*" -not -path "*/public/*" -not -path "*/fixtures/*" | sort | xargs -d "\\n" sha1sum | tr -d "\\r"'],{cwd,encoding:'utf8',maxBuffer:1e8});
    const list=new Map(files.split('\n').filter(Boolean).map(row=>[row.slice(42),row.slice(0,40)]));
    const definitions=new Map(JSON.parse(execFileSync(process.execPath,['-e',"import('./content/missions/index.mjs').then(({missionDefinitions:rows})=>process.stdout.write(JSON.stringify(rows.map(row=>[row.id,JSON.stringify(row),[...new Set(JSON.stringify(row).match(/\"objective\":\\{\"type\":\"\\w+/g)??[])]]))))"],{cwd,encoding:'utf8',maxBuffer:1e9})).map(([id,text,kinds])=>[id,{text,kinds}]));
    return {name,cwd,list,definitions,key:execFileSync('sha1sum',{input:files,encoding:'utf8'}).slice(0,8)+'-'+harnessHash()};};
  const a=side(before,'before'),b=side(after,'after');
  const files=[...new Set([...a.list.keys(),...b.list.keys()])].filter(file=>a.list.get(file)!==b.list.get(file)),code=files.filter(file=>!file.startsWith('content/')&&!/\.test\./.test(file));
  const ids=[...b.definitions.keys()],gone=[...a.definitions.keys()].filter(id=>!b.definitions.has(id)),fresh=ids.filter(id=>!a.definitions.has(id)),both=ids.filter(id=>a.definitions.has(id));
  let wanted=both;
  if(missions==='touched'){
    wanted=both.filter(id=>a.definitions.get(id).text!==b.definitions.get(id).text);
    if(code.length||files.some(file=>file.startsWith('content/')&&!file.startsWith('content/missions/'))){ // greedily the fewest that have every kind of objective
      const need=new Set(both.flatMap(id=>b.definitions.get(id).kinds));for(const id of wanted)for(const kind of b.definitions.get(id).kinds)need.delete(kind);
      while(need.size){const best=both.toSorted((x,y)=>b.definitions.get(y).kinds.filter(kind=>need.has(kind)).length-b.definitions.get(x).kinds.filter(kind=>need.has(kind)).length)[0];wanted.push(best);for(const kind of b.definitions.get(best).kinds)need.delete(kind);}
    }
  }else if(missions!=='all')wanted=missions.split(',');
  const twin=a.key===b.key; // the same files on both sides: flies them twice all the same, which is the proof that a run repeats
  const fly=(where,mission,seed)=>{
    const dir=join(folder,where.key+(twin&&where===b?'-again':'')),out=join(dir,`${mission}.s${seed}.json`);mkdirSync(dir,{recursive:true});
    for(let i=0;i<2&&!existsSync(out);i++){
      const done=spawnSync(process.execPath,['tools/playtest/mission-run.mjs',JSON.stringify({mission,player:'fighter',seed,out})],{cwd:where.cwd,encoding:'utf8',maxBuffer:1e8});
      if(done.signal)continue;
      if(done.status||!existsSync(out))writeFileSync(out,JSON.stringify({crashed:done.stderr.split('\n').filter(line=>/Error|^\s+at /.test(line)).slice(0,3).join(' ').trim()||'exit '+done.status}));
    }
    return existsSync(out)?JSON.parse(readFileSync(out,'utf8')):{unknown:true};
  };
  const walks=where=>{
    const dir=join(folder,where.key+(twin&&where===b?'-again':'')),out=join(dir,`walks-${WALKER}.json`);mkdirSync(dir,{recursive:true});
    if(!existsSync(out)){const done=spawnSync(process.execPath,['tools/playtest/walks.mjs',out],{cwd:where.cwd,encoding:'utf8',maxBuffer:1e8});if(!existsSync(out))return {failed:done.signal??(done.stderr.split('\n').find(line=>/Error/.test(line))||'exit '+done.status)};}
    return JSON.parse(readFileSync(out,'utf8'));
  };
  const broken=[],unknown=[],open=[];let flown=0,alike=0,waiting=0,fights=false;
  const tell=(id,rows)=>{if(!rows.length)return;fights||=rows.some(row=>/times shot down|time under attack/.test(row.what));console.log('\n'+id);for(const row of rows.slice(0,14))console.log(`  ${row.broken?'BROKEN ':'       '}${row.what}`);if(rows.length>14)console.log(`         and ${rows.length-14} more`);if(rows.some(row=>row.broken))broken.push(id);};
  for(const id of gone)if(missions==='all'||missions==='touched')tell(id,[{broken:true,what:'the mission is gone'}]);
  for(const id of fresh)if(missions==='all'||missions==='touched')console.log(`\n${id}\n         new; there is nothing to compare it with`);
  const [was,now]=[a,b].map(walks),told=new Map();
  if(was.failed||now.failed){unknown.push('the walks');console.log(`\nThe missions could not be walked: ${was.failed??now.failed}`);}
  else for(const id of both){
    if(!was[id]&&!now[id])continue;
    const rows=[];
    for(const name of new Set([...Object.keys(was[id]??{}),...Object.keys(now[id]??{})])){
      const [x,y]=[was[id]?.[name],now[id]?.[name]];
      const found=!y?[{broken:true,what:'no longer offered'}]:!x?[{broken:false,what:'now offered'}]:x.crashed&&!y.crashed?[]:differences([x],[y]);
      for(const row of found){const same=rows.find(other=>other.what===row.what);if(same)same.names.push(name);else rows.push({...row,names:[name]});}
    }
    if(rows.length)told.set(id,rows.map(row=>({broken:row.broken,what:`walked ${row.names.join(', ')}: ${row.what}`})));
  }
  if(walk){for(const [id,rows] of told)tell(id,rows);wanted=[];}
  else for(const [id,rows] of told)if(!wanted.includes(id))tell(id,rows);
  for(const id of wanted){
    const walked=told.get(id)??[];
    if(Date.now()>until){waiting++;tell(id,walked);continue;}
    const pair=seed=>[a,b].map(where=>fly(where,id,seed)),first=pair(1);flown++;
    if(first[0].unknown||first[1].unknown){unknown.push(id);tell(id,walked);continue;}
    if(first[0].crashed)unknown.push(id); // nothing to hold the new version against
    if(first[0].crashed||first[1].crashed||!first[0].steps||!first[1].steps){tell(id,[...walked,...(first[1].crashed&&!first[0].crashed?[{broken:true,what:'the run crashes: '+first[1].crashed}]:first[0].crashed?[{broken:false,what:'cannot be flown before the change: '+first[0].crashed.slice(0,200)}]:[])]);continue;}
    if(!finished(first[0])&&!finished(first[1]))open.push(id);
    if(same(...first)){alike++;tell(id,walked);continue;}
    // Worth the other seeds only if the first one shows something.
    if(!differences([first[0]],[first[1]]).length){tell(id,walked);continue;}
    const pairs=[first,...seeds.slice(1).map(pair)].filter(row=>!row[0].unknown&&!row[1].unknown);tell(id,[...walked,...differences(pairs.map(row=>row[0]),pairs.map(row=>row[1]))]);
  }
  if(fights)console.log('\n'+trustNote());
  if(waiting)console.log(`\n${waiting} missions not flown yet; the same command goes on.`);
  if(unknown.length)console.log(`\nNot known: ${unknown.join(', ')}. The version before could not run them, or the system stopped the run twice (then fly again with more memory free).`);
  if(broken.length||waiting||process.env.B5_VERBOSE)console.log(`\n${flown} missions compared, ${alike} of them the same to the last digit; broken: ${broken.join(', ')||'none'}.${open.length?` The pilot finishes neither version of ${open.join(', ')}: later steps were only walked.`:''}`);
  process.exit(broken.length?1:waiting||unknown.length?2:0);
}
