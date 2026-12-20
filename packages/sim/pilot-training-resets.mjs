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

// Keep the earned chapters after spending. A retried receipt, or a newer
// finale replacing a retired one, must not replenish a spent reset.
export function grantChapterReset(account,number){
  if(!account||!chapter(number))return false;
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
