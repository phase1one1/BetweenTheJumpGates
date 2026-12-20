// Word of mouth (docs/plans/word-of-mouth.md): hear a piece, tell it, ask for a tip, mark a reaction seen, and what the venue and the
// Journal show. Pure over (region, pilot, state, catalogue); the order handler runs inside missionTransaction (mission-system.mjs).
// Telling never gives pull. Every id from the client is checked against the catalogue and the pilot's place before anything is written.
import {venueRegular} from './venue-cast.mjs';
import {applyContactChanges} from './consequences.mjs';
import {addPsiHeat} from './psi-heat.mjs';
import {awardTrainingXp} from './pilot-training-account.mjs';
import {wordOf,peekWord,sanitizeWord,wordLimits} from './word-state.mjs';
import {catalogueOf,pieceOf,whereIs,hereOf,fits,heardAt,inYears,holds} from './venue-word-core.mjs';
import {makeTip,tipHolds} from './venue-tips.mjs';
import {systemNames} from './galaxy-sortie.mjs';
import {regularLeads} from './venue-word-leads.mjs';

export const TIP_QUESTION='Anything worth my time out there?';
const finite=value=>Number.isFinite(value)?value:0;
const clamp=(value,low,high)=>Math.max(low,Math.min(high,value));
const unsettled=entry=>entry?.settled===false;

// ---------- hearing ----------
function hearPiece(account,here,state,cat,id,dry){
  const piece=typeof id==='string'&&pieceOf(cat,id);
  if(!piece)return false;
  const word=dry?peekWord(account):wordOf(account);
  if(word.held[id])return true;
  const where=whereIs(piece.from);
  if(!where||where.portId!==here.portId||!here.residents.has(piece.from)||!fits(piece,state,account))return false;
  if(dry)return true;
  word.held[id]={at:state.year,...(piece.conflict&&{settled:false})};
  wordOf(account);
  return true;
}
function hearPrimer(account,here,state,cat,id,dry){
  const primer=typeof id==='string'&&cat.primers.find(entry=>entry.id===id);
  if(!primer)return false;
  const where=whereIs(primer.from);
  if(!where||where.portId!==here.portId||!here.residents.has(primer.from)||!fits(primer,state,account))return false;
  if(dry)return true;
  const word=wordOf(account);
  if(!word.primers.includes(id))word.primers.push(id);
  wordOf(account);
  return true;
}

// ---------- telling ----------
// XP for telling a piece or a finished thread chapter (owner 2026-12-19): the more the best buyer would pay, the bigger the news, the more XP.
// Every taker of the same word earns the same XP, so giving it away is worth as much as selling it.
export const wordXp=item=>10+Math.floor(Math.max(0,...(item?.tell??[]).map(taker=>finite(taker.credits)))/10);
// What a taker gives, applied once the order is known to be valid. Never pull. Standing earned here is capped per faction per campaign year.
// What the standing in a taker's reward really comes to for this pilot now: the yearly cap per faction applies to a gain. The view and the payment both use it.
export function standingGrant(word,taker,year){
  const given=taker.standing;
  if(!given?.faction)return undefined;
  const amount=Math.floor(finite(given.amount)),spent=word.earned?.year===year?word.earned.standing?.[given.faction]??0:0;
  return {faction:given.faction,amount,take:amount>0?Math.max(0,Math.min(amount,wordLimits.standingPerYear-spent)):amount};
}
function applyTaker(account,taker,{year,flags,systemId,source,xp}){
  const word=wordOf(account);
  if(word.earned.year!==year)word.earned={year,standing:{}};
  if(taker.credits)account.credits=Math.max(0,finite(account.credits))+Math.max(0,Math.floor(finite(taker.credits)));
  awardTrainingXp(account,xp);
  const grant=standingGrant(word,taker,year);
  if(grant){
    const {faction,amount,take}=grant,standing=account.missionStanding??={},before=finite(standing[faction]);
    standing[faction]=clamp(before+take,-100,100);
    if(amount>0)word.earned.standing[faction]=(word.earned.standing[faction]??0)+take;
  }
  if(taker.remember?.contactId)applyContactChanges(account,[{contactId:taker.remember.contactId,remember:taker.remember.mark,year}],{runId:'word:'+source});
  const leak=taker.leak;
  if(leak){
    if(leak.psiHeat)addPsiHeat(account,{key:'word:'+source,label:'Careless talk',amount:leak.psiHeat,authored:true,flat:true},{systemId,year,flags});
    if(leak.customs){const heat=account.localHeat??={};heat[systemId]=clamp(finite(heat[systemId])+leak.customs,0,6);}
    if(leak.standing?.faction){const standing=account.missionStanding??={};standing[leak.standing.faction]=clamp(finite(standing[leak.standing.faction])+Math.floor(finite(leak.standing.amount)),-100,100);}
  }
  wordOf(account);
}
// A piece or thread chapter can still be told while its own years and `until` allow it; each taker adds its own years, `when` and `until`.
const sayable=(item,state,account)=>inYears(item,state.year)&&!(item.until&&holds(item.until,state,account));
// `onError(taker|undefined,error)` (the views pass it) turns a malformed predicate into "not open" for that one item or taker; orders pass none and throw.
export function openTakers(item,state,account,onError){
  if(!onError)return sayable(item,state,account)?(item.tell??[]).filter(taker=>fits(taker,state,account)):[];
  try{if(!sayable(item,state,account))return [];}catch(error){onError(undefined,error);return [];}
  return (item.tell??[]).filter(taker=>{try{return fits(taker,state,account);}catch(error){onError(taker,error);return false;}});
}
const takerHere=(here,name)=>{const where=whereIs(name);return !!where&&where.portId===here.portId&&here.residents.has(name);};

function tellPiece(account,here,state,cat,order,dry){
  const piece=typeof order.piece==='string'&&pieceOf(cat,order.piece);
  if(!piece||typeof order.to!=='string')return false;
  const entry=(dry?peekWord:wordOf)(account).held[piece.id];
  if(!entry||entry.told!==undefined||unsettled(entry))return false;
  const taker=openTakers(piece,state,account).find(row=>row.to===order.to);
  if(!taker||!takerHere(here,order.to))return false;
  if(dry)return true;
  applyTaker(account,taker,{year:state.year,flags:state.flags,systemId:here.systemId,source:piece.id,xp:wordXp(piece)});
  wordOf(account).held[piece.id].told=taker.to;
  wordOf(account);
  return true;
}
// Pieces of a thread chapter, all held (and settled).
export const threadComplete=(word,cat,thread,chapter)=>{
  const pieces=cat.venueWord.filter(piece=>piece.thread===thread&&piece.chapter===chapter);
  return pieces.length>0&&pieces.every(piece=>word.held[piece.id]&&!unsettled(word.held[piece.id]));
};
function tellThread(account,here,state,cat,order,dry){
  const thread=cat.wordThreads.find(row=>row.id===order.thread),chapter=thread?.chapters.find(row=>row.chapter===order.chapter);
  if(!chapter||typeof order.to!=='string')return false;
  const word=dry?peekWord(account):wordOf(account),key=thread.id+':'+chapter.chapter;
  if(word.threads[key]||!threadComplete(word,cat,thread.id,chapter.chapter))return false;
  const taker=openTakers(chapter,state,account).find(row=>row.to===order.to);
  if(!taker||!takerHere(here,order.to))return false;
  if(dry)return true;
  applyTaker(account,taker,{year:state.year,flags:state.flags,systemId:here.systemId,source:key,xp:wordXp(chapter)});
  wordOf(account).threads[key]=taker.to;
  wordOf(account);
  return true;
}

// ---------- the order handler ----------
// {action:'wordHear',piece} {action:'wordPrimer',primer} {action:'wordTell',piece,to} {action:'wordTell',thread,chapter,to}
// {action:'wordTip'} {action:'wordSeen',reaction}. Returns true when something was done (or already done).
// `dry` only checks: true when the order would be accepted (or is already done), and nothing is written. The caller runs it first so a refused order
// costs no transaction and no save.
export function wordOrder(region,pilot,order,state,dry=false){
  const cat=catalogueOf(region),here=hereOf(pilot,state),account=pilot?.account;
  if(!here||!account||!order)return false;
  switch(order.action){
    case 'wordHear':return hearPiece(account,here,state,cat,order.piece,dry);
    case 'wordPrimer':return hearPrimer(account,here,state,cat,order.primer,dry);
    case 'wordTell':return order.thread!==undefined?tellThread(account,here,state,cat,order,dry):tellPiece(account,here,state,cat,order,dry);
    case 'wordSeen':{
      const reaction=typeof order.reaction==='string'&&cat.reactions.find(row=>row.id===order.reaction);
      if(!reaction||!here.residents.has(reaction.from)||whereIs(reaction.from)?.portId!==here.portId)return false;
      if(dry)return true;
      const word=wordOf(account),at=cat.reactions.indexOf(reaction);
      if(!word.seen.includes(reaction.id))word.seen.push(reaction.id);
      // Greetings come newest first, so seeing the newest also settles that person's older ones that fit now (later in the catalogue is newer).
      cat.reactions.forEach((older,index)=>{
        if(index>=at||older.from!==reaction.from||word.seen.includes(older.id))return;
        let fitsNow=false;try{fitsNow=fits(older,state,account);}catch{}
        if(fitsNow)word.seen.push(older.id);
      });
      wordOf(account);
      return true;
    }
    case 'wordTip':{
      const regular=venueRegular(here.venue),world=region.get(here.systemId);
      if(!regular||!world||!here.residents.has(regular.name))return false;
      const word=dry?peekWord(account):wordOf(account);
      if(word.tipAsked)return false;
      if(dry)return true;
      word.tip=makeTip(region,world,pilot,state,cat,regular);
      word.tipAsked=true;
      wordOf(account);
      return true;
    }
    default:return false;
  }
}

// ---------- what the venue shows ----------
// One malformed predicate or id costs only its own piece, taker, reaction or thread (and one report per id), never the pilot's whole view.
const reported=new WeakMap();
function reportOnce(region,id,error){
  let ids=reported.get(region);if(!ids)reported.set(region,ids=new Set());
  if(ids.has(id)||ids.size>=200)return;
  ids.add(id);
  try{region.onError?.(error,{word:id});}catch{}
}
// For the callers that build the whole block: a failure leaves out the word block and is reported once.
export function guardedWord(region,id,fn){try{return fn();}catch(error){reportOnce(region,id,error);return undefined;}}
// What a taker pays this pilot now: the standing is what the yearly cap leaves (standingGrant, the same function the payment uses); `capped` names the faction when the cap cut it.
const rewardOf=(item,taker,word,year)=>{
  const grant=standingGrant(word,taker,year);
  return {...(taker.credits&&{credits:taker.credits}),xp:wordXp(item),...(grant&&grant.take!==0&&{standing:{faction:grant.faction,amount:grant.take}}),...(grant&&grant.amount>0&&grant.take<grant.amount&&{capped:grant.faction}),...(taker.remember?.mark&&{remember:taker.remember.mark})};
};
// The newest reaction that fits and is unseen, per contact: it replaces that contact's greeting for this visit.
function greetings(cat,here,state,account,word,attempt,mark,regular){
  const out={};
  for(const reaction of cat.reactions){
    attempt('reaction:'+reaction.id,()=>{
      if(word.seen.includes(reaction.id)||!here.residents.has(reaction.from)||whereIs(reaction.from)?.portId!==here.portId)return;
      if(!fits(reaction,state,account))return;
      out[reaction.from]={id:reaction.id,text:reaction.text};// later entries are newer: they overwrite
      // Somebody with something to say to you counts as a reason to be in the room, as a piece or a card does (the regular is always here).
      if(reaction.from!==regular?.name)mark(reaction.from,'has news');
    });
  }
  return out;
}
// `reasons` tags the people who matter here ("wants to hear it", "knows something", "has news") for venueCastFor; `view` is the venue's word block.
export function wordVenue(region,pilot,state){
  const cat=catalogueOf(region),here=hereOf(pilot,state),account=pilot?.account;
  if(!here||!account)return {reasons:{},view:undefined};
  const word=peekWord(account),reasons={},pieces=[],tells=[],primers=[],told=[];
  const mark=(name,reason)=>{if(!reasons[name]||reason==='wants to hear it')reasons[name]=reason;};
  const attempt=(id,fn)=>{try{return fn();}catch(error){reportOnce(region,id,error);}};
  const regular=venueRegular(here.venue);
  for(const piece of cat.venueWord)attempt('piece:'+piece.id,()=>{
    const entry=word.held[piece.id],at=whereIs(piece.from);
    if(at?.portId===here.portId&&here.residents.has(piece.from)&&(entry?.at===state.year||fits(piece,state,account))){
      // Heard word stays on offer while it is current; after that it lives in the Journal, so a regular is not buried in old questions.
      pieces.push({id:piece.id,from:piece.from,ask:piece.ask,heard:!!entry,...(entry&&{text:piece.text,why:piece.why,title:piece.title,...(piece.careful&&{careful:piece.careful})})});
      if(!entry&&piece.from!==regular?.name)mark(piece.from,'knows something');
    }
    if(!entry)return;
    for(const taker of piece.tell??[])if(entry.told===taker.to&&takerHere(here,taker.to))told.push({piece:piece.id,title:piece.title,to:taker.to,reply:taker.reply});
    const open=entry.told===undefined&&!unsettled(entry)?openTakers(piece,state,account,(taker,error)=>reportOnce(region,'taker:'+piece.id+':'+(taker?.to??''),error)):[];
    for(const taker of open){
      if(!takerHere(here,taker.to))continue;
      tells.push({piece:piece.id,title:piece.title,to:taker.to,label:taker.label,wants:taker.wants,...(open.length>1&&{closes:true}),...rewardOf(piece,taker,word,state.year),...(taker.leak&&{leak:taker.leak.text}),...(piece.careful&&{careful:piece.careful})});
      mark(taker.to,'wants to hear it');
    }
  });
  for(const thread of cat.wordThreads)for(const chapter of thread.chapters)attempt('thread:'+thread.id+':'+chapter.chapter,()=>{
    const key=thread.id+':'+chapter.chapter,done=word.threads[key];
    for(const taker of chapter.tell??[])if(done===taker.to&&takerHere(here,taker.to))told.push({thread:thread.id,chapter:chapter.chapter,title:thread.title,to:taker.to,reply:taker.reply});
    const open=!done&&threadComplete(word,cat,thread.id,chapter.chapter)?openTakers(chapter,state,account,(taker,error)=>reportOnce(region,'taker:'+key+':'+(taker?.to??''),error)):[];
    for(const taker of open){
      if(!takerHere(here,taker.to))continue;
      tells.push({thread:thread.id,chapter:chapter.chapter,title:thread.title,to:taker.to,label:taker.label,wants:taker.wants,...(open.length>1&&{closes:true}),...rewardOf(chapter,taker,word,state.year),...(taker.leak&&{leak:taker.leak.text})});
      mark(taker.to,'wants to hear it');
    }
  });
  for(const primer of cat.primers)attempt('primer:'+primer.id,()=>{
    if(whereIs(primer.from)?.portId!==here.portId||!here.residents.has(primer.from)||!fits(primer,state,account)&&!word.primers.includes(primer.id))return;
    const heard=word.primers.includes(primer.id);
    primers.push({id:primer.id,from:primer.from,title:primer.title,ask:primer.ask,heard,...(heard&&{text:primer.text})});
  });
  const greet=greetings(cat,here,state,account,word,attempt,mark,regular);
  // A tip about somewhere real names the place, so the pilot can plot a course; a quiet or spent tip names none.
  const place=word.tipAsked&&word.tip&&word.tip.kind!=='quiet'&&attempt('tip-place',()=>tipHolds(region,word.tip))?{systemId:word.tip.systemId,system:systemNames[word.tip.systemId]??word.tip.systemId,...(word.tip.portId&&{portId:word.tip.portId})}:{};
  const tip=regular&&{from:regular.name,ask:TIP_QUESTION,...(word.tipAsked&&word.tip&&{line:word.tip.line}),...place};
  // A regular with something new to say, or a card waiting, doesn’t also send the pilot elsewhere.
  const quiet=!!regular&&!pieces.some(piece=>piece.from===regular.name&&!piece.heard)&&!tells.some(tell=>tell.to===regular.name);
  const next=regular&&attempt('leads',()=>regularLeads(region,pilot,state,cat,here,word,regular,{quiet,attempt,openFor:piece=>openTakers(piece,state,account,()=>{})}));
  const view={...next,...(pieces.length&&{pieces}),...(tells.length&&{tells}),...(primers.length&&{primers}),...(told.length&&{told}),...(Object.keys(greet).length&&{greet}),...(tip&&{tip})};
  return {reasons,view};
}

// ---------- what the Journal shows ----------
// Ids and state only (the authored text lives in the client's copy of the catalogue; venue-word-join.mjs puts them together), so five
// seasons of word stay a few KB. held: {id:{u?:1 unsettled, t?:1 true half, g?:1 the other half can no longer be heard, to?:told, o?:[names who would hear it now]}};
// threads: {'thread:chapter':{to?:told, o?:[names]}} for complete chapters; primers: heard ids. Ids the catalogue does not know are left out.
export function wordJournal(region,pilot,state){
  const cat=catalogueOf(region),account=pilot?.account;
  if(!account?.word)return undefined;
  const word=peekWord(account),held={},threads={};
  const attempt=(id,fn)=>{try{return fn();}catch(error){reportOnce(region,id,error);}};
  // A half whose years are over, or whose `until` holds, can no longer be heard.
  const passed=item=>!!item.years&&state.year>item.years[1]||!!item.until&&holds(item.until,state,account);
  for(const piece of cat.venueWord)attempt('piece:'+piece.id,()=>{
    const entry=word.held[piece.id];if(!entry)return;
    const open=entry.told===undefined&&!unsettled(entry)?openTakers(piece,state,account,(taker,error)=>reportOnce(region,'taker:'+piece.id+':'+(taker?.to??''),error)).map(taker=>taker.to):[];
    const partner=piece.conflict&&pieceOf(cat,piece.conflict),lost=partner&&unsettled(entry)&&!word.held[partner.id]&&passed(partner);
    held[piece.id]={...(unsettled(entry)&&{u:1}),...(entry.truth&&{t:1}),...(lost&&{g:1}),...(entry.told!==undefined&&{to:entry.told}),...(open.length&&{o:open})};
  });
  for(const thread of cat.wordThreads)for(const chapter of thread.chapters)attempt('thread:'+thread.id+':'+chapter.chapter,()=>{
    const key=thread.id+':'+chapter.chapter;
    if(!threadComplete(word,cat,thread.id,chapter.chapter))return;
    const open=word.threads[key]?[]:openTakers(chapter,state,account,(taker,error)=>reportOnce(region,'taker:'+key+':'+(taker?.to??''),error)).map(taker=>taker.to);
    threads[key]={...(word.threads[key]&&{to:word.threads[key]}),...(open.length&&{o:open})};
  });
  const primers=cat.primers.filter(primer=>word.primers.includes(primer.id)).map(primer=>primer.id);
  const tip=attempt('tip',()=>word.tip&&word.tip.kind!=='quiet'&&tipHolds(region,word.tip)?{kind:word.tip.kind,line:word.tip.line,systemId:word.tip.systemId,...(word.tip.portId&&{portId:word.tip.portId})}:undefined);
  if(!Object.keys(held).length&&!primers.length&&!tip)return undefined;
  return {year:state.year,held,threads,primers,...(tip&&{tip})};
}
// A locked answer that waits for word of mouth: the berth where the first missing piece can be heard now, for the client's course
// button. Undefined when no word is missing, nobody has it to tell, or the pilot is already there.
const wordsIn=test=>test.word!==undefined?[test.word]:(test.all??test.any??[]).flatMap(wordsIn);
export function unlockCourse(region,pilot,state,when){
  return guardedWord(region,'unlock',()=>{
    const cat=catalogueOf(region),held=peekWord(pilot.account)?.held??{};
    for(const id of wordsIn(when)){
      const piece=!held[id]&&pieceOf(cat,id),at=piece&&heardAt(piece,state,pilot.account);
      if(at)return pilot.docked&&pilot.portId===at.portId?undefined:at;
    }
  });
}
export {sanitizeWord,inYears};
