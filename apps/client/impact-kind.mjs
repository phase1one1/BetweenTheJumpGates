// Ship reactor events carry a blastRadius too, but their warning/detonation
// timeline takes precedence over the immediate ammunition-blast effect.
export function impactKind(hit){
  if(Number.isFinite(hit?.detonateTick))return 'ship-detonation';
  if(Number.isFinite(hit?.blastRadius))return 'blast';
  return 'impact';
}
