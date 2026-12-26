// Word of mouth: what a person gives for word, or an answer to a case brings (venue-case.mjs). One row shape for both:
// {credits?, standing?:{faction,amount}, remember?:{contactId,mark}, leak?:{psiHeat?,customs?,standing?,text}, access?:{stationId,zone}}.
import {applyContactChanges,applyAccessChanges} from './consequences.mjs';
import {addPsiHeat} from './psi-heat.mjs';
import {awardTrainingXp} from './pilot-training-account.mjs';
import {wordOf,wordLimits} from './word-state.mjs';

const finite=value=>Number.isFinite(value)?value:0;
const clamp=(value,low,high)=>Math.max(low,Math.min(high,value));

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
export function applyTaker(account,taker,{year,flags,systemId,source,xp}){
  const word=wordOf(account);
  if(word.earned.year!==year)word.earned={year,standing:{}};
  if(taker.credits)account.credits=Math.max(0,finite(account.credits))+Math.max(0,Math.floor(finite(taker.credits)));
  if(xp)awardTrainingXp(account,xp);
  const grant=standingGrant(word,taker,year);
  if(grant){
    const {faction,amount,take}=grant,standing=account.missionStanding??={},before=finite(standing[faction]);
    standing[faction]=clamp(before+take,-100,100);
    if(amount>0)word.earned.standing[faction]=(word.earned.standing[faction]??0)+take;
  }
  if(taker.remember?.contactId)applyContactChanges(account,[{contactId:taker.remember.contactId,remember:taker.remember.mark,year}],{runId:'word:'+source});
  if(taker.access)applyAccessChanges(account,[{kind:'access',stationId:taker.access.stationId,zone:taker.access.zone,grant:true,year}]);
  const leak=taker.leak;
  if(leak){
    if(leak.psiHeat)addPsiHeat(account,{key:'word:'+source,label:'Careless talk',amount:leak.psiHeat,authored:true,flat:true},{systemId,year,flags});
    if(leak.customs){const heat=account.localHeat??={};heat[systemId]=clamp(finite(heat[systemId])+leak.customs,0,6);}
    if(leak.standing?.faction){const standing=account.missionStanding??={};standing[leak.standing.faction]=clamp(finite(standing[leak.standing.faction])+Math.floor(finite(leak.standing.amount)),-100,100);}
  }
  wordOf(account);
}
