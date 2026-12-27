// rewards.bonuses [{when, credits, text, on?}]: extra pay for work a mission does not ask for. When the run ends, every bonus whose `when`
// (any mission predicate) holds is paid once into the crew's shared bonus and `text` names it on the result screen. `on:'failure'` pays only a
// run that failed: the stages of a long job that were already done. The credits follow the contract level like the pay itself.
// A row of 0 credits pays nothing: it is a line about something the run lost or missed.
// Bonuses stay off the offer card (offerRewards), because they would give away what is going to happen.
import {testMissionPredicate} from './mission-predicates.mjs';
import {committedLevel,scaledCredits} from './combat-rank-scaling.mjs';

export const MAX_BONUSES=6;
export function settleRunBonuses(state,run){
  const rules=run.definitionSnapshot?.rewards?.bonuses;
  if(!rules||run.bonuses)return;
  run.bonuses=rules.filter(rule=>(rule.on??'success')===run.stage&&testMissionPredicate(rule.when,state,run))
    .map(rule=>({text:rule.text,credits:scaledCredits(run.definitionSnapshot,rule.credits,committedLevel(run))}));
  const credits=run.bonuses.reduce((sum,row)=>sum+row.credits,0);
  if(!credits)return;
  if(run.policyVersion===2)run.sharedBonus=(run.sharedBonus??0)+credits;
  else for(const member of run.members)member.bonusCredits=(member.bonusCredits??0)+credits;
}
// What an optional objective pays: the bonus that waits for it and for nothing else. Shown on the Operations card once the objective opens.
export function optionalPay(run,id){
  const rule=run.definitionSnapshot?.rewards?.bonuses?.find(row=>row.when?.optionalComplete===id&&row.on!=='failure');
  return rule?scaledCredits(run.definitionSnapshot,rule.credits,committedLevel(run)):0;
}
export const runBonusLines=run=>(run.bonuses??[]).map(row=>row.text+(row.credits?' '+(run.stage==='failure'?'Paid':'Bonus')+' '+row.credits+' cr.':''));
export function offerRewards(rewards){
  if(!rewards.bonuses)return rewards;
  const {bonuses,...shown}=rewards;return shown;
}
export function runBonusesProblem(rules,predicate){
  if(!Array.isArray(rules)||!rules.length||rules.length>MAX_BONUSES)return 'bonuses must be a list of 1-'+MAX_BONUSES;
  for(const rule of rules){
    if(!rule||typeof rule!=='object'||Object.keys(rule).some(key=>!['when','credits','text','on'].includes(key)))return 'a bonus has an unsupported field';
    if(!Number.isSafeInteger(rule.credits)||rule.credits<0||rule.credits>5000)return 'bonus credits must be 0-5000';
    if(typeof rule.text!=='string'||!rule.text.trim()||rule.text!==rule.text.trim()||rule.text.length>120)return 'a bonus needs 1-120 characters of text';
    if(rule.on!==undefined&&!['success','failure'].includes(rule.on))return 'a bonus is paid on success or failure';
    if(!rule.when)return 'a bonus needs a condition';
    predicate(rule.when);
  }
  return '';
}
