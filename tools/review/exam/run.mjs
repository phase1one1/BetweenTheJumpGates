// Holds the exam (cases.mjs). Run through scripts/mission-exam.mjs. One JSON argument: {only:[ids] or null, jobs, minutes, folder, version}
// Flights are kept in `folder` under the version of the game, the fault and the harness. The rules and the ledger are applied anew every time, so
// after a change to a rule the exam takes seconds. With `minutes` it starts nothing new after that time; the same command goes on from there.
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {copyOf} from '../../playtest/revisions.mjs';
import {cases as proved,play} from '../../playtest/prove.mjs';
import {pool} from '../../playtest/shared.mjs';
import {harnessHash} from '../../playtest/version.mjs';
import {applyRules,keyOf,recordsOf,trusts} from '../ledger.mjs';
import {clearOld} from '../frozen.mjs';
import {root} from '../places.mjs';
import limits from '../limits.json' with {type:'json'};
import {CLEAN,FAULTY} from './cases.mjs';
import {hashOf,plantedCopy} from './plant.mjs';

const read=file=>{try{return JSON.parse(readFileSync(file,'utf8'));}catch{return null;}};
/** What the rules say about the steps of a case: {blocks, doubted}, each [{key, step, saw}]. `steps` null: all of them. */
export function findingsIn(rules,steps){
  const of=field=>rules.flatMap(rule=>(rule[field]??[]).filter(row=>!steps||steps.includes(row.step)).map(row=>({key:keyOf(rule.id,row.kind),step:row.step,saw:row.saw})));
  return {blocks:of('blocks'),doubted:of('doubted')};
}
/** A faulty case: caught when a rule that should see the fault blocks, otherwise missed, or seen without blocking: 'noted' where one of the rules that should
 * see it may block and did not, 'as far as' where the ledger lets none of them block, so that a note is all there can be.
 * `without`: the same steps without the fault. A finding that is there too is not about the fault. */
export function markFaulty(row,found,without=null,records=recordsOf()){
  const there=new Set([...without?.blocks??[],...without?.doubted??[]].map(one=>one.key+' '+one.step)),about=list=>list.filter(one=>row.expect.includes(one.key)&&!there.has(one.key+' '+one.step));
  const blocks=about(found.blocks),notes=about(found.doubted);
  return {mark:blocks.length?'caught':!notes.length?'missed':row.expect.some(key=>trusts(records,key,limits))?'noted':'as far as',by:blocks.length?blocks:notes,instead:[...found.blocks,...found.doubted].filter(one=>!there.has(one.key+' '+one.step)&&!row.expect.includes(one.key))};
}
export const markClean=found=>({mark:found.blocks.length?'false alarm':found.doubted.length?'noted':'silent',by:found.blocks.length?found.blocks:found.doubted});

async function main(){
  const {only=null,jobs=4,minutes=0,folder,version:today}=JSON.parse(process.argv[2]),began=Date.now(),late=()=>minutes&&Date.now()-began>minutes*60e3;
  clearOld(folder);
  const harness=harnessHash(),scratch=mkdtempSync(join(tmpdir(),'b5-exam-')),children=new Set(),copies=new Map();
  const clear=()=>{for(const child of children)child.kill('SIGKILL');rmSync(scratch,{recursive:true,force:true});};
  for(const signal of ['SIGINT','SIGTERM','SIGHUP'])process.on(signal,()=>{clear();process.exit(130);});
  const start=(cwd,...words)=>new Promise(done=>{const child=spawn(process.execPath,words,{cwd,stdio:['ignore','ignore','pipe']});let said='';children.add(child);child.stderr.on('data',data=>{said=(said+data).slice(-4000);});child.on('close',()=>{children.delete(child);done(/^\w*Error.*$/m.exec(said)?.[0]?.slice(0,200));});});
  // The copies: today's game, an old one, or today's with a fault in it. Made when first needed.
  const copy=(key,make)=>{if(!copies.has(key))copies.set(key,make());return copies.get(key);};
  const clean=()=>copy('today',()=>copyOf(root,scratch)),gameOf=row=>row.revision?copy(row.revision,()=>copyOf(row.revision,scratch)):row.plant?copy(row.id,()=>plantedCopy(clean(),join(scratch,'fault-'+row.id),row)):clean();
  const nameOf=row=>(row.revision??today+(row.plant?'+'+row.id+'-'+hashOf(row.plant):''))+'-'+harness;
  try{
    const chosen=row=>!only||only.includes(row.id),faulty=FAULTY.filter(chosen),sound=CLEAN.filter(chosen),shown=proved.filter(row=>chosen({id:'prove-'+row.id}));
    const work=new Map(),saves=new Map(),flightsOf=new Map();
    const plan=(row,as=row)=>{const name=nameOf(as),place=join(folder,name),files=[];
      for(const [past,player,scene,count=1] of row.flights){const out=join(place,[row.mission,past,player,scene,count>1?count:'','json'].filter(Boolean).join('.'));files.push(out);
        if(read(out)?.label===name||work.has(out))continue;
        work.set(out,async()=>{
          mkdirSync(place,{recursive:true});
          // The way to the mission is the same with the fault and without it.
          const saver=as.plant?{...as,plant:undefined}:as,save=join(folder,nameOf(saver),`${row.mission}.${past}.gz`);
          if(!saves.has(save))saves.set(save,existsSync(save)?0:(mkdirSync(join(folder,nameOf(saver)),{recursive:true}),start(gameOf(saver),'tools/playtest/past-run.mjs',JSON.stringify({past,to:row.mission,saveTo:save,story:save.replace('.gz','.story'),label:nameOf(saver)}))));
          await saves.get(save);if(!existsSync(save)){writeFileSync(out,JSON.stringify({label:name,why:`${past} is never offered it`}));return;}
          const fly=from=>start(gameOf(as),'tools/playtest/mission-run.mjs',JSON.stringify({mission:row.mission,past,player,seed:1,label:name,name:past,save,out,...(scene&&{scene:{step:scene,count,...(from&&{from})}})}));
          let failed=await fly();if(scene&&!read(out)?.steps)failed=await fly(scene); // nobody could fly there: put at its beginning
          if(!read(out))writeFileSync(out,JSON.stringify({label:name,why:failed??'the flight left no result'}));
        });}
      return files;};
    for(const row of [...faulty,...sound]){flightsOf.set(row,plan(row));if(row.plant)flightsOf.set(row.id,plan(row,{...row,plant:undefined}));}
    // The cases of `playtest.mjs prove`: the game that had the defect, and the one that has it no more.
    const provers=createHash('sha1');for(const file of ['prove.mjs','agency.mjs'])provers.update(readFileSync(join(root,'tools/playtest',file)));
    const proofs=harness+'-'+provers.digest('hex').slice(0,6),proofOf=(row,revision)=>join(folder,`${revision??today}-${proofs}`,`prove-${row.id}.json`);
    for(const row of shown)for(const revision of [row.broken,...(row.broken?[row.fixed]:[])]){const out=proofOf(row,revision);if(existsSync(out)||work.has(out))continue;
      work.set(out,async()=>{mkdirSync(join(out,'..'),{recursive:true});await start(root,fileURLToPath(import.meta.url),JSON.stringify({prove:row.id,cwd:gameOf({revision}),scratch:mkdtempSync(join(scratch,'prove-')),out}));});}
    const wanted=[...work],most=wanted.length;let done=0;
    if(most)console.log(`${most} runs to make, ${jobs} at a time.`);
    await pool(wanted,Math.min(4,jobs),async([out,make])=>{const at=Date.now();await make();done++;console.log(`  ${done}/${most} ${out.slice(folder.length+1)} (${Math.round((Date.now()-at)/1000)} s)`);},()=>!late());

    const definitions=async row=>(await import(pathToFileURL(join(gameOf(row),'content/missions/index.mjs')).href)).missionDefinitions,left=[];
    const look=async(row,files,as=row)=>{
      const results=files.map(read),lacking=results.filter(run=>!run).length;if(lacking)return left.push(row.id),null;
      const runs=results.filter(run=>run.steps),all=await definitions(as),definition=all.find(one=>one.id===row.mission);
      if(files.length&&!runs.some(run=>!row.steps||run.steps.some(step=>row.steps.includes(step.node))))return {unflown:results.map(run=>run.why??`${run.status}: ${run.done}`).join('; ')};
      // Without the owner's log, his waivers and the cards' reasons: the flights alone have to show it.
      return findingsIn(applyRules({definition,definitions:all,runs,log:[],limits,waivers:[],cardOf:()=>null}),row.steps);
    };
    const lines=[],count={},say=(kind,mark,id,text)=>{count[kind+' '+mark]=(count[kind+' '+mark]??0)+1;lines.push(`  ${mark.padEnd(11)} ${id}: ${text}`);};
    const tell=by=>[...new Set(by.map(one=>one.key))].join(', ')+(by[0]?` (${by[0].saw.slice(0,170)})`:'');
    lines.push('Faulty: a rule should speak');
    for(const row of faulty){
      const found=await look(row,flightsOf.get(row));if(!found)continue;if(found.unflown){say('faulty','not flown',row.id,`${row.says}. ${found.unflown}`);continue;}
      const without=row.plant?await look(row,flightsOf.get(row.id),{...row,plant:undefined}):null;if(row.plant&&!without)continue;
      // Without a flight that has not the fault, nobody knows what it changed.
      if(without?.unflown){say('faulty','not flown',row.id,`${row.says}. Without the fault: ${without.unflown}`);continue;}
      const {mark,by,instead}=markFaulty(row,found,without);
      say('faulty',mark,row.id,(mark==='as far as'?'noted, as far as this rule goes: ':'')+row.says+(by.length?' ← '+tell(by):'')+(mark==='missed'&&instead.length?'. Said instead: '+tell(instead):''));
    }
    const proof=(row,revision)=>{const file=proofOf(row,revision),result=read(file);if(!result&&!left.includes('prove-'+row.id))left.push('prove-'+row.id);return result;};
    for(const row of shown){const result=proof(row,row.broken);if(result)say('faulty',result.found.length?'caught':result.failed?'not flown':'missed','prove-'+row.id,`${row.says}${result.found.length?` ← ${row.check} (${result.found[0].slice(0,170)})`:result.failed?'. '+result.failed:''}`);}
    lines.push('Clean: the rules should be silent');
    for(const row of sound){const found=await look(row,flightsOf.get(row));if(!found)continue;if(found.unflown){say('clean','not flown',row.id,found.unflown);continue;}const {mark,by}=markClean(found);say('clean',mark,row.id,`${row.mission} ${row.steps?.join(', ')??'whole'}${by.length?' ← '+tell(by):''}`);}
    for(const row of shown.filter(row=>row.broken)){const result=proof(row,row.fixed);if(result)say('clean',result.found.length?'false alarm':result.chances?'silent':'not flown','prove-'+row.id,`${row.check} in the game without the defect${result.found.length?' ← '+result.found[0].slice(0,170):''}`);}
    const n=key=>count[key]??0;
    lines.push('',`Faulty: ${n('faulty caught')} caught, ${n('faulty noted')} only noted though a rule may block it, ${n('faulty as far as')} noted as far as the rule goes (the ledger lets it leave only notes), ${n('faulty missed')} missed, ${n('faulty not flown')} not flown.`,
      `Clean: ${n('clean silent')} silent, ${n('clean noted')} with a note, ${n('clean false alarm')} false alarms, ${n('clean not flown')} not flown.`);
    if(left.length)lines.push(`Not finished: ${[...new Set(left)].join(', ')}. The same command goes on from here.`);
    const text=[`Game ${today}, harness ${harness}, ${Math.round((Date.now()-began)/1000)} s.`,...lines].join('\n');console.log(text);if(!only)writeFileSync(join(folder,'exam.txt'),text+'\n');
    process.exitCode=left.length?3:n('faulty missed')+n('faulty noted')+n('faulty not flown')+n('clean false alarm')+n('clean not flown')?1:0;
  }finally{clear();}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const job=JSON.parse(process.argv[2]);
  if(job.prove){const row=proved.find(one=>one.id===job.prove),{chances,found,failed}=play(row,job.cwd,'exam',job.scratch);writeFileSync(job.out,JSON.stringify({chances,failed,found:found.map(one=>one.saw)}));}
  else await main();
}
