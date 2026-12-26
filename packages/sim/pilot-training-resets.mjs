import {pilotTrainingLevel} from './pilot-training.mjs';
// Both live settlement and the v7 upgrade use the pilot's own campaign
// completions. Year changes alone miss the fourth and fifth finales.
const finales=new Map([
  ['ch1-chrysalis',1],['ch2-twilight',2],['ch3-shadow-dancing',3],['ch4-endgame',4],
  ['ch5-fall',5],['ch5-objects-at-rest',5] // Older pilots already flew the coda.
]);
export const resetChapterForId=id=>finales.get(id)??0;
export const resetChapterOf=definition=>definition?.kind==='campaign'?resetChapterForId(definition.id):0;
const chapter=value=>Number.isInteger(value)&&value>=1&&value<=5;
export const resetBalance=training=>chapter(training?.resets)?training.resets:0;

// Below FREE_RESET_LEVEL a reset at any port is free and leaves the banked ones alone. Otherwise it spends one, anywhere.
export const FREE_RESET_LEVEL=10;
export const freeReset=pilot=>!!pilot?.docked&&pilotTrainingLevel((pilot.account?.training??pilot.training)?.xp??0)<FREE_RESET_LEVEL;
export const resetAllowed=pilot=>freeReset(pilot)||resetBalance(pilot?.account?.training??pilot?.training)>0;

// Why a pilot may not train or reset right now, or ''. The server and the Skills page both ask here. A jump is no bar:
// nothing reads a trained value once when a jump begins, so a change holds at once, in the gate and on the lane.
export function trainingRefusal(pilot,activeTechnique=false){
  if(pilot?.disabled||(Number.isFinite(pilot?.hull)&&pilot.hull<=0)||pilot?.trainingRecoverySeconds>0)return 'Recover your ship before changing training.';
  if(activeTechnique)return 'Wait for the active technique to end before changing training.';
  return '';
}

// Only these chapters pay a reset: 3 and the campaign's end. The save migration asks here too, so a new save isn't paid for the others when it loads.
const paying=new Set([3,5]);
// Keep the earned chapters after spending. A retried receipt, or a newer
// finale replacing a retired one, must not replenish a spent reset.
export function grantChapterReset(account,number){
  if(!account||!paying.has(number))return false;
  const training=account.training??{xp:0,revision:0,ranks:{},cooldowns:{}};
  const earned=new Set(Array.isArray(training.resetChapters)?training.resetChapters.filter(chapter):[]);
  if(earned.has(number))return false;
  earned.add(number);
  account.training={...training,resets:Math.min(5,resetBalance(training)+1),resetChapters:[...earned].sort()};
  return true;
}

export function settleChapterReset(region,run,account){
  if(region.trainingReplay||run.stage!=='success')return 0;
  const number=resetChapterOf(run.definitionSnapshot);
  return grantChapterReset(account,number)?number:0;
}
