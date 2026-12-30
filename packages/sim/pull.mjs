import {peekAccountConsequences} from './consequences.mjs';
import {wordPersonal} from './word-state.mjs';
import {roadTrust} from './hidden-road.mjs';
import {rangerCommission} from './white-star.mjs';

// Mission design plan sections 3.2 and 6 (E1, E2). Pull is the personal order/ambition score every fork option may carry.
//  - A fork option carries pull: 'order' | 'ambition'. The run records each pull choice (run.pullChoices) and settlement applies it.
//  - Success gives the chosen side +2. Failure gives the chosen side +1 and the other side +1.
//  - Every committed pilot (run member) receives the pull of every fork any member chose (owner answer 2, 2026-11-27).
//  - Generated contracts (kind 'contract') are capped at +1 per side per success and +4 per chapter (campaign year).
// The score is stored as account.pull = {order, ambition}; it is never shown as a number on a choice card.
export const pullSides=Object.freeze(['order','ambition']);
export const compactValues=Object.freeze(['vorlon','shadow','none']);
export const PULL_SUCCESS=2;
export const PULL_FAILURE_OWN=1;
export const PULL_FAILURE_OTHER=1;
export const CONTRACT_PULL_PER_MISSION=1;
export const CONTRACT_PULL_PER_CHAPTER=4;
export const PULL_LIMIT=999;

export const emptyPull=()=>({order:0,ambition:0});
const count=value=>Number.isSafeInteger(value)&&value>0?Math.min(value,PULL_LIMIT):0;
const otherSide=side=>side==='order'?'ambition':'order';
// Generated work is kind 'contract' (authored contracts and the generated templates alike), or any definition marked generated.
export const isGeneratedMission=definition=>definition?.kind==='contract'||definition?.generated===true;

// Reads never create anything.
export function peekPull(account){const pull=account?.pull;return {order:count(pull?.order),ambition:count(pull?.ambition)};}
export function accountPull(account){
  const pull=account.pull&&typeof account.pull==='object'&&!Array.isArray(account.pull)?account.pull:(account.pull=emptyPull());
  pull.order=count(pull.order);pull.ambition=count(pull.ambition);
  return pull;
}
// The pilot's personal snapshot for predicates: the consequences record plus the pull and compact the pull/compact predicates read.
export function personalWithPull(account){
  return {...peekAccountConsequences(account),pull:peekPull(account),compact:account?.patrons?.compact??null,compactBroken:account?.patrons?.broken===true?account.patrons.brokenFrom??'any':null,...(account?.patrons?.withdrawn?.length&&{compactWithdrawn:[...account.patrons.withdrawn]}),word:wordPersonal(account),road:roadTrust(account),commission:rangerCommission(account)};
}
export function testPullPredicate(spec,personal){return (Number(personal?.pull?.[spec.side])||0)>=spec.min;}
// P5 compact scenes: {pullLeads: side} holds when that side is ahead or level with the other, and above zero (both brokers on a tie).
export function testPullLeadsPredicate(side,personal){
  const own=Number(personal?.pull?.[side])||0,other=Number(personal?.pull?.[otherSide(side)])||0;
  return own>0&&own>=other;
}
// {compactBroken: 'vorlon'|'shadow'}: that compact ended, by the pilot's break or by the patron's withdrawal, and is not offered again.
// {compactBroken: 'any'}: the pilot has broken a compact. That can be done only once.
export const compactBrokenValues=Object.freeze(['vorlon','shadow','any']);
export function testCompactBrokenPredicate(value,personal){
  const broken=personal?.compactBroken??null;
  return value==='any'?broken!==null:broken===value||personal?.compactWithdrawn?.includes(value)===true;
}
export function testCompactPredicate(value,personal){
  const held=personal?.compact??null;
  return value==='none'?!held:held===value;
}
export function pullRequirementText(spec){return spec.side==='order'?'This lead is open only to pilots who have kept to duty and the rules.':'This lead is open only to pilots who have chased their own ends.';}
export function compactRequirementText(value){return value==='none'?'This lead is open only to pilots who hold no compact.':'This lead needs the '+value+' compact.';}

// One recorded fork choice. Called by the engine when a choice with a pull tag is taken.
export function recordPullChoice(run,node,choice,actorKey){
  if(!pullSides.includes(choice.pull))return;
  (run.pullChoices??=[]).push({node,choice:choice.id,side:choice.pull,by:actorKey});
}
// What the run earns at its terminal outcome, before any per-pilot chapter cap. Pure.
export function missionPull(run,definition,outcome){
  const earned=emptyPull();
  for(const row of run.pullChoices??[]){
    if(outcome==='success')earned[row.side]+=PULL_SUCCESS;
    else{earned[row.side]+=PULL_FAILURE_OWN;earned[otherSide(row.side)]+=PULL_FAILURE_OTHER;}
  }
  if(isGeneratedMission(definition))for(const side of pullSides)earned[side]=Math.min(earned[side],CONTRACT_PULL_PER_MISSION);
  return earned;
}
// Settlement for one pilot. Returns the pull actually applied (the generated per-chapter cap can reduce it).
export function applyPull(account,earned,{year=2258,generated=false}={}){
  const applied=emptyPull();
  if(!earned)return applied;
  const pull=accountPull(account);
  let room=Infinity,record;
  if(generated){
    record=account.pullContract&&account.pullContract.year===year?account.pullContract:(account.pullContract={year,earned:0});
    room=Math.max(0,CONTRACT_PULL_PER_CHAPTER-count(record.earned));
  }
  for(const side of pullSides){
    const take=Math.min(count(earned[side]),room,PULL_LIMIT-pull[side]);
    if(take<=0)continue;
    pull[side]+=take;applied[side]=take;room-=take;
  }
  if(record)record.earned=count(record.earned)+applied.order+applied.ambition;
  return applied;
}
// E8: the tooltip on a choice card's pull marker. Until the patrons are revealed (world flags canon.vorlonsRevealed / canon.shadowsRevealed)
// it is a question; afterwards it names the patron the marker leans toward (◇ order: Vorlon, ◆ ambition: Shadow).
export function pullHint(side,flags={}){
  if(side==='order')return flags['canon.vorlonsRevealed']===true?'Vorlon':'Who are you?';
  if(side==='ambition')return flags['canon.shadowsRevealed']===true?'Shadow':'What do you want?';
  return undefined;
}
export const pullIsEmpty=pull=>!pull||!pull.order&&!pull.ambition;
