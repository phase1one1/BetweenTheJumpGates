// Bounded arithmetic oracle for the accepted table only; no random draws or rewards.
const rows = Object.freeze([
  [70,25,5,0,0], [50,32,15,3,0], [25,36,28,10,1],
  [10,25,40,22,3], [5,15,35,38,7],
].map(Object.freeze));

export function lootOddsPercent(difficultyIndex, storyDepthIndex) {
  if (![difficultyIndex,storyDepthIndex].every(value => Number.isInteger(value) && value >= 0 && value <= 4)) {
    throw new RangeError('indices must be integers from 0 through 4');
  }
  // The contract's quality score equals (2*difficulty + depth)/3.
  const numerator = 2*difficultyIndex + storyDepthIndex;
  const low = Math.floor(numerator/3), remainder = numerator%3;
  const high = Math.min(4,low+1);
  return rows[low].map((value,i) => ((3-remainder)*value + remainder*rows[high][i])/3);
}
