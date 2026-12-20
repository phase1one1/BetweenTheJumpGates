// Mission storyboard: the story-threads report (<out>/threads.md). A static pass over every authored mission (no runs): where each
// mission flag is set and read, setups never paid off, payoffs with no setup, and each design card's `json threads` block (plants,
// payoffs, secret, memorable moment) checked against the content. Schema: docs/plans/mission-storyboard.md.
import {existsSync,readFileSync,readdirSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {missionReads,missionWrites} from './flags.mjs';
import {readCard} from './card.mjs';

/** Game source outside the content (packages, server): code can read a flag (the news, psi rules) or set one (canon milestones). */
export function sourceText(root){
  const out=[];
  const walk=dir=>{
    if(!existsSync(dir))return;
    for(const name of readdirSync(dir)){
      if(['node_modules','dist','.tmp','fixtures'].includes(name))continue;
      const path=join(dir,name),info=statSync(path);
      if(info.isDirectory())walk(path);
      else if(/\.mjs$/.test(name)&&!/\.test\./.test(name))out.push(readFileSync(path,'utf8'));
    }
  };
  for(const dir of ['packages/sim','apps/server'])walk(join(root,dir));
  return out.join('\n');
}
/** The threads blocks of every definition that has a design card: [{missionId, path, threads}] (threads may be {error}). */
export function readThreadCards(root,definitions){
  return definitions.map(definition=>({definition,card:readCard(root,definition)})).filter(row=>row.card?.threads).map(({definition,card})=>({missionId:definition.id,path:card.path,threads:card.threads}));
}

const escape=key=>key.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const PLANNED=/^planned ch[45]\b/i;
/**
 * Static analysis. definitions: every authored mission; cards: readThreadCards(); options: {source (sourceText), engineFlags (flags the
 * canon envelope sets)}. Returns {flags: Map flag -> {sets, reads, codeReads, codeSets, engine}, neverPaid:[{flag, level, sets, why}],
 * noSetup:[{flag, reads}], cards:[{missionId, path, error, moment, plants, payoffs, secret}], counts}.
 */
export function analyseThreads(definitions,cards=[],{source='',engineFlags=[]}={}){
  const flags=new Map(),row=flag=>flags.get(flag)??flags.set(flag,{flag,sets:[],reads:[],codeReads:false,codeSets:false,engine:false}).get(flag);
  for(const definition of definitions){
    for(const write of missionWrites(definition))if(write.kind==='flag')row(write.flag).sets.push(write);
    for(const read of missionReads(definition))if(read.kind==='flag')row(read.flag).reads.push(read);
  }
  for(const entry of flags.values()){
    const quoted="['\"]"+escape(entry.flag)+"['\"]";
    entry.codeReads=new RegExp('flags\\??\\.?\\[\\s*'+quoted+'\\s*\\](?!\\s*=[^=])|\\bflag\\s*:\\s*'+quoted).test(source);
    entry.codeSets=new RegExp('flags\\[\\s*'+quoted+'\\s*\\]\\s*=[^=]').test(source);
    // Canon milestone flags (canon.* and the envelope's list) are read by the canon envelope and may be set by it.
    entry.engine=engineFlags.includes(entry.flag)||entry.flag.startsWith('canon.');
  }
  const plants=new Map();
  for(const card of cards)for(const plant of card.threads?.plants??[])if(plant?.flag)plants.set(plant.flag,{...plant,missionId:card.missionId});
  const neverPaid=[],noSetup=[];
  for(const entry of [...flags.values()].sort((a,b)=>a.flag.localeCompare(b.flag))){
    if(entry.sets.length&&!entry.reads.length&&!entry.codeReads&&!entry.engine){
      const plant=plants.get(entry.flag),planned=plant&&PLANNED.test(String(plant.payoff??'').trim());
      neverPaid.push({flag:entry.flag,level:planned?'NOTE':'WARN',sets:entry.sets,why:planned?'card plans the payoff: '+plant.payoff:plant?'card payoff: '+(plant.payoff??'none given'):'no design card plants it'});
    }
    if(entry.reads.length&&!entry.sets.length&&!entry.codeSets&&!entry.engine)noSetup.push({flag:entry.flag,reads:entry.reads});
  }
  const byMission=new Map(definitions.map(definition=>[definition.id,definition]));
  const cardRows=cards.map(card=>{
    const t=card.threads;
    if(t?.error)return {missionId:card.missionId,path:card.path,error:t.error};
    const setBy=(flag,missionId)=>(flags.get(flag)?.sets??[]).filter(write=>!missionId||write.missionId===missionId);
    const readBy=(flag,missionId)=>(flags.get(flag)?.reads??[]).filter(read=>!missionId||read.missionId===missionId);
    const problems=[];
    if(t.missionId&&t.missionId!==card.missionId)problems.push('card says '+t.missionId+', mission is '+card.missionId);
    const plantRows=(t.plants??[]).map(plant=>{
      const own=setBy(plant.flag,card.missionId),readers=[...new Set(readBy(plant.flag).map(read=>read.missionId))];
      if(!own.length)problems.push('plant '+plant.flag+' is not set by '+card.missionId);
      return {...plant,set:own.length>0,readers};
    });
    const payoffRows=(t.payoffs??[]).map(payoff=>{
      const reads=readBy(payoff.flag,card.missionId).length>0,from=payoff.from?setBy(payoff.flag,payoff.from).length>0:setBy(payoff.flag).length>0;
      if(!reads)problems.push('payoff '+payoff.flag+' is not read by '+card.missionId);
      if(!from)problems.push('payoff '+payoff.flag+' is not set by '+(payoff.from??'any mission'));
      return {...payoff,read:reads,setInFrom:from};
    });
    let secret=null;
    if(t.secret&&t.secret.flag){
      const proximity=setBy(t.secret.flag).filter(write=>['proximity','disabled'].includes(write.trigger?.kind));
      secret={...t.secret,proximity:proximity.length>0,sets:setBy(t.secret.flag)};
      if(!proximity.length)problems.push('secret '+t.secret.flag+' is not set by a proximity or disabled encounter event');
    }
    if(!byMission.has(card.missionId))problems.push('no authored mission '+card.missionId);
    return {missionId:card.missionId,path:card.path,moment:t.memorableMoment??null,plants:plantRows,payoffs:payoffRows,secret,problems};
  });
  return {flags,neverPaid,noSetup,cards:cardRows,counts:{flags:flags.size,warn:neverPaid.filter(row=>row.level==='WARN').length,note:neverPaid.filter(row=>row.level==='NOTE').length,fail:noSetup.length,cardProblems:cardRows.reduce((n,card)=>n+(card.error?1:card.problems.length),0)}};
}

const where=row=>row.missionId+(row.nodeId?'/'+row.nodeId:'')+' ('+row.where+')';
/** Markdown for <out>/threads.md. Returns {markdown, status}. */
export function renderThreads(analysis,{secretsFound=new Map()}={}){
  const {flags,neverPaid,noSetup,cards,counts}=analysis,out=[];
  const status=counts.fail?'FAIL':counts.warn||counts.cardProblems?'WARN':'PASS';
  out.push('# Story threads','');
  out.push('Static pass over every authored mission (`content/missions/*.mjs`) and the `json threads` block of each design card. Generated by tools/reports/mission-storyboard.mjs. '+status+': '+counts.fail+' payoff(s) with no setup (FAIL), '+counts.warn+' setup(s) never paid off (WARN), '+counts.note+' with a payoff planned in chapter 4 or 5 (NOTE), '+counts.cardProblems+' card problem(s). '+counts.flags+' flags in all.','');
  out.push('## Payoffs with no setup (FAIL)','');
  out.push(noSetup.length?'A mission reads these flags but no mission, game code or canon milestone sets them, so the branch they guard can never be taken.':'None.');
  for(const row of noSetup)out.push('- **FAIL** `'+row.flag+'` read at '+row.reads.map(where).join('; '));
  out.push('','## Setups never paid off','');
  out.push(neverPaid.length?'A mission sets these flags but no mission predicate, game code or the canon envelope reads them. WARN unless the card plans the payoff for chapter 4 or 5.':'None.');
  for(const row of neverPaid)out.push('- **'+row.level+'** `'+row.flag+'` set at '+row.sets.map(set=>where(set)+'='+JSON.stringify(set.value)).join('; ')+'. '+row.why);
  out.push('','## Design cards','');
  if(!cards.length)out.push('No design card has a `json threads` block yet.','');
  for(const card of cards){
    out.push('### '+card.missionId,'');
    out.push('Card: '+card.path);
    if(card.error){out.push('- **WARN** '+card.error,'');continue;}
    out.push('Memorable moment: '+(card.moment?card.moment:'(none given)'));
    for(const plant of card.plants)out.push('- Plant `'+plant.flag+'`'+(plant.set?'':' (**not set by this mission**)')+': '+(plant.meaning??'')+' Payoff: '+(plant.payoff??'none')+'. Read in content by: '+(plant.readers.length?plant.readers.join(', '):'nothing yet')+'.');
    for(const payoff of card.payoffs)out.push('- Payoff `'+payoff.flag+'` from '+(payoff.from??'?')+': '+(payoff.how??'')+(payoff.read?'':' (**not read by this mission**)')+(payoff.setInFrom?'':' (**not set by '+(payoff.from??'any mission')+'**)'));
    if(card.secret){
      const found=secretsFound.get(card.secret.flag);
      out.push('- Secret `'+card.secret.flag+'`: '+(card.secret.how??'')+'. '+(card.secret.proximity?'Set by a proximity or disabled encounter event in the content.':'**Not set by a proximity or disabled encounter event in the content.**')+(found===undefined?'':found.length?' Found by the bot on '+found.join(', ')+'.':' Not found by the bot (NOTE: the bot does not explore).'));
    }else out.push('- Secret: none declared.');
    for(const problem of card.problems)out.push('- **WARN** '+problem);
    out.push('');
  }
  out.push('## Every flag','');
  out.push('| flag | set at | read at |','|---|---|---|');
  for(const entry of [...flags.values()].sort((a,b)=>a.flag.localeCompare(b.flag))){
    const sets=entry.sets.map(set=>where(set)+'='+JSON.stringify(set.value));if(entry.codeSets)sets.push('game code');if(entry.engine)sets.push('canon milestone');
    const reads=entry.reads.map(read=>where(read)+'=='+JSON.stringify(read.equals));if(entry.codeReads)reads.push('game code');if(entry.engine)reads.push('canon envelope');
    out.push('| `'+entry.flag+'` | '+(sets.join('; ')||'nothing')+' | '+(reads.join('; ')||'nothing')+' |');
  }
  out.push('');
  return {markdown:out.join('\n'),status};
}
