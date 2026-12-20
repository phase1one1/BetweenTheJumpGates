export const pilotDefeatTiming=Object.freeze({alarm:0,critical:.24,external:.9,blast:3,recovery:5});
export const pilotDefeatTickRate=30;
// A positive final tick keeps a rescued pilot out of flight until they confirm.
export const recoveryReadySeconds=1/pilotDefeatTickRate;

export function pilotDefeatAge(hit,snapshotTick,offsetSeconds=0) {
  return Math.max(0,(snapshotTick-hit.tick)/pilotDefeatTickRate+Math.min(.2,offsetSeconds));
}

export function pilotDefeatPhase(age) {
  if(age<pilotDefeatTiming.critical) return 'alarm';
  if(age<pilotDefeatTiming.external) return 'critical';
  if(age<pilotDefeatTiming.blast) return 'external';
  return 'aftermath';
}
