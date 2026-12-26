// Gossip cases (spec 11.8): a question that several people each know a part of. The pilot hears the clues as pieces of news (cluesOf in
// venue-word-core.mjs), works out the answer and commits to it, in the Journal's Word tab or to somebody's face, and can be wrong.
// Server only. What leaves this file never says what is right, how many clues there are, or whether all were heard: `right`, `needs` and the
// outcomes stay here, and a hint or a reply is sent only once the pilot has had it. The order handler runs inside missionTransaction.
import {portById} from './port-services.mjs';
import {systemNames} from './galaxy-sortie.mjs';
import {wordOf,peekWord} from './word-state.mjs';
import {piecesOf,pieceOf,whereIs,inYears,caseUses} from './venue-word-core.mjs';
import {applyTaker,standingGrant,wordXp} from './venue-word-pay.mjs';
import {giveUnique} from './chapter-uniques.mjs';
import {accessZoneById} from './consequences.mjs';

export const FREE_HINTS=1;
// The tag on everybody who would hear an answer: the same on each of them, so it never points at the right one.
export const LISTENER_TAG='might listen';
const caseOf=(cat,id)=>typeof id==='string'?(cat.cases??[]).find(entry=>entry.id===id):undefined;
const heldClues=(entry,word)=>entry.clues.filter(clue=>word.held[clue.id]);
// 'solved', 'closed' (its years are over) or 'open'. A case the pilot has heard nothing of has no record, and is not shown.
const stateOf=(entry,record,year)=>record.solved?'solved':inYears(entry,year)?'open':'closed';
const listenersOf=entry=>entry.answer.where==='person'?[entry.answer.to,...entry.answer.listeners??[]]:[];
const enough=(entry,word)=>heldClues(entry,word).length>=entry.needs;
// A right answer now is worth less: something wrong was said before, or more than the free hint was asked for.
const isLate=record=>record.tries>0||record.hints.length>FREE_HINTS;

/** The first clue of a case opens its record. `word` is the pilot's live record (hearPiece in venue-word.mjs). */
export function beginCase(word,id,year){(word.cases??={})[id]??={tries:0,hints:[],at:year};}

// ---------- what can be picked ----------
// Systems are every system on the star chart, so the client lists them itself. People are everybody who told the pilot something they still
// hold; clues are the clues of this case they hold, and with `threads` every thread piece they hold. Both are in alphabetical order, which
// says nothing. One answer cannot name the same clue twice (`once` tells the client).
const byLabel=(a,b)=>a.label.localeCompare(b.label);
function optionsOf(pick,entry,cat,word){
  if(Array.isArray(pick.from))return pick.from.map(({id,label})=>({id,label}));
  const held=piecesOf(cat).filter(piece=>word.held[piece.id]);
  if(pick.from==='people')return [...new Set(held.map(piece=>piece.from))].map(name=>({id:name,label:name})).sort(byLabel);
  if(pick.from==='clues')return held.filter(piece=>piece.case===entry.id||pick.threads===true&&piece.thread).map(piece=>({id:piece.id,label:piece.title})).sort(byLabel);
  return undefined;
}
const pickable=(pick,id,entry,cat,word)=>typeof id==='string'&&(pick.from==='systems'?Object.hasOwn(systemNames,id):!!optionsOf(pick,entry,cat,word)?.some(option=>option.id===id));
const cluesTwice=(picks,said)=>{const named=said.filter((_,index)=>picks[index].from==='clues');return new Set(named).size!==named.length;};
const labelOf=(pick,id,cat)=>pick?.from==='systems'?systemNames[id]??id:Array.isArray(pick?.from)?pick.from.find(option=>option.id===id)?.label??id:pick?.from==='clues'?pieceOf(cat,id)?.title??id:id;
const picksView=(entry,cat,word)=>entry.answer.picks.map(pick=>({ask:pick.ask,...(pick.from==='systems'?{from:'systems'}:{options:optionsOf(pick,entry,cat,word)}),...(pick.from==='clues'&&entry.answer.picks.filter(other=>other.from==='clues').length>1&&{once:true})}));

// ---------- outcomes ----------
// `near` rows are read in order; a null in their picks, or no `to`, means any.
const nearOf=(entry,said,to)=>(entry.outcomes.near??[]).find(row=>(row.picks??[]).every((id,index)=>id===null||id===said[index])&&(row.to===undefined||row.to===to));
const outcomeOf=(entry,record)=>record.solved?entry.outcomes[record.solved]:record.tries&&record.said?nearOf(entry,record.said,record.to)??entry.outcomes.wrong:undefined;
function resultView(entry,record,cat){
  const outcome=outcomeOf(entry,record);
  if(!outcome)return undefined;
  const {credits,standing,remember,access,prize}=outcome;
  return {kind:record.solved?'solved':'wrong',text:outcome.text,note:outcome.note,said:(record.said??[]).map((id,index)=>labelOf(entry.answer.picks[index],id,cat)),...(record.to&&{to:record.to}),
    ...(credits&&{credits}),...(standing&&!record.cut&&{standing}),...(record.cut&&{capped:standing?.faction}),...(remember&&{remember:remember.mark}),...(prize&&{prize:true}),
    ...(access&&{access:accessZoneById(access.stationId,access.zone)?.label})};
}

// ---------- orders ----------
// {action:'wordAnswer',case,picks:[id per pick],to?}  {action:'wordRethink',case,clue}. `dry` only checks. A journal answer is given at any
// berth; one said to a person, at that person's. After a wrong answer the pilot has to leave the dock before trying again.
export function caseOrder(region,pilot,order,state,cat,here,dry){
  const entry=caseOf(cat,order.case),account=pilot.account,word=peekWord(account),record=entry&&word.cases?.[entry.id];
  if(!record||stateOf(entry,record,state.year)!=='open')return false;
  const isHere=name=>!!here&&whereIs(name)?.portId===here.portId&&here.residents.has(name);
  if(order.action==='wordRethink'){
    const clue=entry.clues.find(row=>row.id===order.clue);
    if(!clue||!word.held[clue.id]||!isHere(clue.from))return false;
    if(!dry&&!record.hints.includes(clue.id)){wordOf(account).cases[entry.id].hints.push(clue.id);wordOf(account);}
    return true;
  }
  const {picks,right,to}=entry.answer,said=order.picks,port=pilot.docked&&portById.get(pilot.portId);
  if(!port||record.docked||!enough(entry,word)||!Array.isArray(said)||said.length!==picks.length)return false;
  if(entry.answer.where==='person'?!listenersOf(entry).includes(order.to)||!isHere(order.to):order.to!==undefined)return false;
  if(!picks.every((pick,index)=>pickable(pick,said[index],entry,cat,word))||cluesTwice(picks,said))return false;
  if(dry)return true;
  const solved=right.every((id,index)=>id===said[index])&&order.to===to?isLate(record)?'late':'right':undefined;
  const wrongTo=!solved&&order.to!==undefined?[...new Set([...record.missedTo??[],order.to])]:record.missedTo;
  const next={...record,...(wrongTo&&{missedTo:wrongTo}),tries:record.tries+(solved?0:1),docked:true,said:[...said],...(order.to!==undefined&&{to:order.to}),...(solved&&{solved})};
  delete next.cut;
  const outcome=outcomeOf(entry,next),grant=standingGrant(word,outcome,state.year);
  if(grant&&grant.take<grant.amount)next.cut=true;
  wordOf(account).cases[entry.id]=next;
  applyTaker(account,outcome,{year:state.year,flags:state.flags,systemId:port.systemId,source:'case:'+entry.id+(solved?'':':'+next.tries),xp:solved?wordXp({tell:[entry.outcomes.right]}):0});
  if(outcome.prize)giveUnique(region,region.get(port.systemId),pilot,outcome.prize,{key:'case:'+entry.id,destination:port.id,title:entry.title,all:'You own everything that was on offer.'});
  return true;
}

// ---------- what the venue shows ----------
// `rethinks`: the people who gave a clue, while the case is open; `costs` when asking makes a right answer worth less. `answers`: a case the
// pilot can speak of to a listener who is here, or what that listener just said. `listeners`: who gets LISTENER_TAG, from the first clue until
// the case is over (and until the pilot leaves the dock after the answer, so that nobody walks out mid-word). `greetings`: {name:[case ids]},
// people whose own greeting is a clue to an open case (`greeting` in its answer): only a reaction that reads that case may replace it.
export function caseVenue(cat,here,state,word,{attempt,mark}){
  const rethinks=[],answers=[],listeners=new Set(),greetings={},isHere=name=>whereIs(name)?.portId===here.portId&&here.residents.has(name);
  for(const entry of cat.cases??[])attempt('case:'+entry.id,()=>{
    const record=word.cases?.[entry.id];if(!record)return;
    const open=stateOf(entry,record,state.year)==='open';
    if(open)for(const clue of heldClues(entry,word)){
      if(!isHere(clue.from))continue;
      const heard=record.hints.includes(clue.id);
      rethinks.push({case:entry.id,clue:clue.id,from:clue.from,title:clue.title,heard,...(heard?{text:clue.rethink}:!isLate(record)&&record.hints.length>=FREE_HINTS&&{costs:true})});
      mark(clue.from,'knows something');
    }
    if(open)for(const name of entry.answer.greeting??[])(greetings[name]??=[]).push(entry.id);
    for(const to of listenersOf(entry)){
      if(!isHere(to))continue;
      if(open||record.docked)listeners.add(to);
      const result=record.docked&&record.to===to?resultView(entry,record,cat):undefined;
      if(result||open&&enough(entry,word)){
        answers.push({case:entry.id,to,title:entry.title,question:entry.question,...(result?{result}:record.docked?{wait:true}:{warning:entry.answer.warning,picks:picksView(entry,cat,word)})});
      }
    }
  });
  return {listeners,greetings,view:{...(rethinks.length&&{rethinks}),...(answers.length&&{answers})}};
}
/** May this reaction replace its speaker's own greeting? */
export const mayGreet=(reaction,greetings)=>!greetings[reaction.from]?.some(id=>!caseUses(reaction.when).some(use=>use.id===id));

// ---------- the Journal ----------
// One row per case the pilot has heard a clue of. `hold` says why an open case cannot be answered now: 'more' (not enough heard), 'again'
// (a wrong answer in this docking) or 'dock' (in flight). Spoken words are left out once a case is over: the notes are enough.
export function caseJournal(pilot,state,cat,word,attempt){
  const rows=[];
  for(const entry of cat.cases??[])attempt('case:'+entry.id,()=>{
    const record=word.cases?.[entry.id];if(!record)return;
    const now=stateOf(entry,record,state.year),open=now==='open',person=entry.answer.where==='person',result=resultView(entry,record,cat);
    const hold=!enough(entry,word)?'more':record.docked?'again':!person&&!pilot.docked?'dock':undefined;
    rows.push({id:entry.id,title:entry.title,question:entry.question,state:now,
      clues:heldClues(entry,word).map(clue=>({id:clue.id,title:clue.title,from:clue.from,note:clue.note,...(open&&{words:clue.words,...(record.hints.includes(clue.id)&&{hint:clue.rethink})})})),
      ...(open&&{where:entry.answer.where,...(hold?{hold}:person?{listeners:listenersOf(entry).sort()}:{warning:entry.answer.warning,picks:picksView(entry,cat,word)})}),
      ...(result&&{result})});
  });
  return rows;
}
