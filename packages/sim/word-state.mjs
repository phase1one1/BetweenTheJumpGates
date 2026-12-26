// Word of mouth (docs/plans/word-of-mouth.md): the pilot's account record, `account.word`. Additive, defaulted on read, finite numbers
// only, every list and map capped; unknown ids are tolerated (they stay inert). No catalogue knowledge here, so pull.mjs and the
// save migration can use it without a cycle.
//   held   {id:{at:year, settled?:bool, told?:name}}  settled is present (false) from the day a piece with a conflict is heard
//   threads {'thread:chapter':takerName}              a finished thread chapter that was told
//   seen   [reaction ids]    primers [primer ids heard]    earned {year,standing:{faction:n}}   tip {...}   tipAsked (this visit)
//   cases  {id:{tries:wrong answers, hints:[clue ids], at:year, solved?:'right'|'late', docked?:true, said?:[last answer], to?:name, cut?:true, missedTo?:[names]}}
//          a gossip case (venue-case.mjs), from its first clue on; absent without one. `docked`: answered in this docking. `cut`: the
//          year's standing limit took from its pay. `missedTo`: everybody who was ever told a wrong answer.
export const wordLimits=Object.freeze({held:160,threads:24,seen:400,primers:80,standingPerYear:6,idLength:64,factions:12,cases:20,hints:8,picks:4,tries:99,listeners:8});
const plain=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
const isId=value=>typeof value==='string'&&value.length>0&&value.length<=wordLimits.idLength&&!['__proto__','constructor','prototype'].includes(value);
const year=value=>Number.isSafeInteger(value)&&value>=2000&&value<=3000?value:2258;
const text=(value,max)=>typeof value==='string'?value.replace(/\p{Cc}/gu,' ').trim().slice(0,max):'';

export const emptyWord=()=>({held:{},threads:{},seen:[],primers:[],earned:{year:0,standing:{}}});

function cleanTip(tip){
  if(!plain(tip)||!isId(tip.kind)||!isId(tip.systemId)||!text(tip.line,300))return undefined;
  return {kind:tip.kind,systemId:tip.systemId,...(isId(tip.portId)&&{portId:tip.portId}),...(isId(tip.subject)&&{subject:tip.subject}),
    ...(text(tip.goods,60)&&{goods:text(tip.goods,60)}),...(text(tip.ship,60)&&{ship:text(tip.ship,60)}),line:text(tip.line,300),at:year(tip.at)};
}
const count=(value,max)=>Number.isSafeInteger(value)&&value>0?Math.min(value,max):0;
const names=(value,max)=>[...new Set((Array.isArray(value)?value:[]).filter(name=>typeof name==='string'&&name.length>0&&name.length<=60))].slice(-max);
const idList=(value,max)=>[...new Set((Array.isArray(value)?value:[]).filter(isId))].slice(-max);
function cleanCases(raw){
  const cases={};
  if(plain(raw))for(const [id,entry] of Object.entries(raw).slice(-wordLimits.cases)){
    if(!isId(id)||!plain(entry))continue;
    const said=Array.isArray(entry.said)&&entry.said.length<=wordLimits.picks&&entry.said.every(isId)?[...entry.said]:undefined;
    const missedTo=names(entry.missedTo,wordLimits.listeners);
    cases[id]={tries:count(entry.tries,wordLimits.tries),hints:idList(entry.hints,wordLimits.hints),at:year(entry.at),...(['right','late'].includes(entry.solved)&&{solved:entry.solved}),
      ...(entry.docked===true&&{docked:true}),...(said&&{said}),...(said&&typeof entry.to==='string'&&entry.to.length>0&&entry.to.length<=60&&{to:entry.to}),...(entry.cut===true&&{cut:true}),...(missedTo.length&&{missedTo})};
  }
  return cases;
}
// Rebuilds the record in place of whatever is stored (a hand-damaged or older one included). Pure over its input, returns the clean record.
export function sanitizeWord(raw){
  const word=emptyWord();
  if(!plain(raw))return word;
  if(plain(raw.held))for(const [id,entry] of Object.entries(raw.held).slice(-wordLimits.held)){
    if(!isId(id)||!plain(entry))continue;
    word.held[id]={at:year(entry.at),...(typeof entry.settled==='boolean'&&{settled:entry.settled}),...(entry.truth===true&&{truth:true}),...(typeof entry.told==='string'&&entry.told.length>0&&entry.told.length<=60&&{told:entry.told})};
  }
  if(plain(raw.threads))for(const [key,name] of Object.entries(raw.threads).slice(-wordLimits.threads))if(isId(key)&&typeof name==='string'&&name.length>0&&name.length<=60)word.threads[key]=name;
  word.seen=idList(raw.seen,wordLimits.seen);word.primers=idList(raw.primers,wordLimits.primers);
  const cases=cleanCases(raw.cases);if(Object.keys(cases).length)word.cases=cases;
  if(plain(raw.earned)){
    word.earned.year=Number.isSafeInteger(raw.earned.year)?raw.earned.year:0;
    if(plain(raw.earned.standing))for(const [faction,amount] of Object.entries(raw.earned.standing).slice(0,wordLimits.factions))
      if(isId(faction)&&Number.isFinite(amount))word.earned.standing[faction]=Math.max(0,Math.min(wordLimits.standingPerYear,Math.floor(amount)));
  }
  const tip=cleanTip(raw.tip);if(tip)word.tip=tip;
  if(raw.tipAsked===true)word.tipAsked=true;
  return word;
}
// Reads never create anything; writes (`wordOf`) rebuild the stored record so every cap holds after each change.
export const peekWord=account=>account?.word?sanitizeWord(account.word):emptyWord();
export function wordOf(account){return account.word=sanitizeWord(account.word);}

// The pilot's snapshot for predicates: ids that count as held (a conflicting piece counts only once settled), and who each was told to.
export function wordPersonal(account){
  const raw=account?.word?.held,held=[],told={};
  if(plain(raw))for(const [id,entry] of Object.entries(raw)){
    if(!plain(entry)||!isId(id))continue;
    if(entry.settled!==false)held.push(id);
    if(typeof entry.told==='string')told[id]=entry.told;
  }
  // A told thread chapter answers {wordTold:{id:'thread:chapter'}} the same way.
  if(plain(account?.word?.threads))for(const [key,name] of Object.entries(account.word.threads))if(isId(key)&&typeof name==='string')told[key]=name;
  const cases={};
  for(const [id,entry] of Object.entries(cleanCases(account?.word?.cases)))cases[id]={...(entry.solved&&{solved:entry.solved}),...(entry.tries&&{missed:true}),...(entry.missedTo&&{missedTo:entry.missedTo})};
  return {held,told,...(Object.keys(cases).length&&{cases})};
}
// {case:{id,is,to?}}: `solved` is right or late, `missed` at least one wrong answer (also once solved; with `to`, one said to that person),
// `open` begun and not solved.
export const caseStates=Object.freeze(['right','late','solved','missed','open']);
export function testCasePredicate(spec,personal){
  const entry=personal?.word?.cases?.[spec.id];
  if(!entry)return false;
  return spec.is==='solved'?!!entry.solved:spec.is==='missed'?spec.to===undefined?!!entry.missed:!!entry.missedTo?.includes(spec.to):spec.is==='open'?!entry.solved:entry.solved===spec.is;
}
// The pilot has left the dock: a new visit may ask for a tip again and give another answer to a case.
export function leaveDock(account){
  const word=account?.word;if(!word)return;
  if(word.tipAsked)delete word.tipAsked;
  if(plain(word.cases))for(const entry of Object.values(word.cases))if(entry?.docked)delete entry.docked;
}
export function testWordPredicate(id,personal){return !!personal?.word?.held?.includes(id);}
export function testWordToldPredicate(spec,personal){
  const to=personal?.word?.told?.[spec.id];
  return to!==undefined&&(spec.to===undefined||to===spec.to);
}
export const wordRequirementText=()=>'Someone you have not yet met has seen this before. Ask around the ports.';
