// Word of mouth (docs/plans/word-of-mouth.md): the pilot's account record, `account.word`. Additive, defaulted on read, finite numbers
// only, every list and map capped; unknown ids are tolerated (they stay inert). No catalogue knowledge here, so pull.mjs and the
// save migration can use it without a cycle.
//   held   {id:{at:year, settled?:bool, told?:name}}  settled is present (false) from the day a piece with a conflict is heard
//   threads {'thread:chapter':takerName}              a finished thread chapter that was told
//   seen   [reaction ids]    primers [primer ids heard]    earned {year,standing:{faction:n}}   tip {...}   tipAsked (this visit)
export const wordLimits=Object.freeze({held:160,threads:24,seen:400,primers:80,standingPerYear:6,idLength:64,factions:12});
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
// Rebuilds the record in place of whatever is stored (a hand-damaged or older one included). Pure over its input, returns the clean record.
export function sanitizeWord(raw){
  const word=emptyWord();
  if(!plain(raw))return word;
  if(plain(raw.held))for(const [id,entry] of Object.entries(raw.held).slice(-wordLimits.held)){
    if(!isId(id)||!plain(entry))continue;
    word.held[id]={at:year(entry.at),...(typeof entry.settled==='boolean'&&{settled:entry.settled}),...(entry.truth===true&&{truth:true}),...(typeof entry.told==='string'&&entry.told.length>0&&entry.told.length<=60&&{told:entry.told})};
  }
  if(plain(raw.threads))for(const [key,name] of Object.entries(raw.threads).slice(-wordLimits.threads))if(isId(key)&&typeof name==='string'&&name.length>0&&name.length<=60)word.threads[key]=name;
  const list=(value,max)=>[...new Set((Array.isArray(value)?value:[]).filter(isId))].slice(-max);
  word.seen=list(raw.seen,wordLimits.seen);word.primers=list(raw.primers,wordLimits.primers);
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
  return {held,told};
}
export function testWordPredicate(id,personal){return !!personal?.word?.held?.includes(id);}
export function testWordToldPredicate(spec,personal){
  const to=personal?.word?.told?.[spec.id];
  return to!==undefined&&(spec.to===undefined||to===spec.to);
}
export const wordRequirementText=()=>'Someone you have not yet met has seen this before. Ask around the ports.';
