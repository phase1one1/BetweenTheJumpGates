// rewards.perSurvivor {group, credits, beyond?, noun?}: a successful run pays a little more for every ship of a friendly group that is still flying
// at the end (`beyond` of them are expected anyway and pay nothing). It is settled once, into the crew's shared bonus, when the run ends.
import {findMissionEntities} from './mission-entities.mjs';
import {committedLevel,scaledCredits} from './combat-rank-scaling.mjs';

export const survivorCredits=(definition,level)=>definition.rewards?.perSurvivor?scaledCredits(definition,definition.rewards.perSurvivor.credits,level):0;
/** Counts the survivors and adds their credits to the run. Returns the living ships (none when the run has no such bonus). */
export function settleSurvivorBonus(region,run){
  const definition=run.definitionSnapshot,rule=definition?.rewards?.perSurvivor,record=rule&&run.groups?.[rule.group];
  if(!record||run.survivorBonus)return [];
  const alive=findMissionEntities(region,run,rule.group).filter(ship=>!ship.destroyed&&!ship.disabled&&ship.hull>0);
  const credits=Math.max(0,alive.length-(rule.beyond??0))*survivorCredits(definition,committedLevel(run));
  run.survivorBonus={saved:alive.length,total:record.ids.length,credits,...(rule.noun&&{noun:rule.noun})};
  if(run.policyVersion===2)run.sharedBonus=(run.sharedBonus??0)+credits;
  else for(const member of run.members)member.bonusCredits=(member.bonusCredits??0)+credits;
  return alive;
}
export const survivorNoun=rule=>rule?.noun??'ship';// what the players call one of them
export function survivorLine(run){
  const bonus=run.survivorBonus;
  if(!bonus||bonus.total<2&&!bonus.credits&&bonus.saved)return '';
  const noun=survivorNoun(bonus);
  return noun[0].toUpperCase()+noun.slice(1)+'s saved: '+bonus.saved+' of '+bonus.total+'.'+(bonus.credits?' Bonus '+bonus.credits+' cr.':' No bonus.');
}
export function survivorBonusProblem(rule,spawned){
  if(!rule||typeof rule!=='object'||Array.isArray(rule))return 'perSurvivor must be an object';
  if(Object.keys(rule).some(key=>!['group','credits','beyond','noun'].includes(key)))return 'perSurvivor has an unsupported field';
  if(!Number.isSafeInteger(rule.credits)||rule.credits<1||rule.credits>1000)return 'perSurvivor credits must be 1-1000';
  if(rule.beyond!==undefined&&(!Number.isSafeInteger(rule.beyond)||rule.beyond<0||rule.beyond>8))return 'perSurvivor beyond must be 0-8';
  if(rule.noun!==undefined&&!/^[a-z][a-z -]{1,23}$/.test(rule.noun))return 'perSurvivor noun must be a short lower-case word';
  if(!spawned||spawned.hostile)return 'perSurvivor needs a friendly spawned group';
  return '';
}
