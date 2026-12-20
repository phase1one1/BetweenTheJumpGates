import {PILOT_TRAINING_RANK_FACTORS} from './pilot-training.mjs';

// Probabilities are fractions; invalid persisted ranks contribute no bonus.
export function boardingOdds(baseChance,ranks={},sourceTier=0,targetTier=0){
  const base=Number.isFinite(baseChance)?Math.max(0,Math.min(1,baseChance)):0;
  const factor=id=>Number.isInteger(ranks?.[id])&&ranks[id]>=0&&ranks[id]<=5?PILOT_TRAINING_RANK_FACTORS[ranks[id]]:0;
  const tier=value=>Number.isInteger(value)&&value>=0&&value<=4?value:0;
  const gap=Math.max(0,tier(targetTier)-tier(sourceTier));
  return {loot:Math.min(.95,base+.10*factor('breach-1')),hijack:Math.min(.15,base/8*(1+.50*factor('prize-1')))/2**gap};
}
