// A crippled ship limps (owner 2026-12-03): a drive damaged by an emergency exit from hyperspace, or a hull below a quarter of its
// maximum, halves the ship's speed limit. The two do not stack. The drive stays damaged until repaired in port; the hull limp ends as
// soon as the hull is back above the line.
export const LIMP_FACTOR=0.5;
export const HULL_LIMP_FRACTION=0.25;

/** Why the ship limps: 'drive', 'hull', or null. */
export function limpCause(ship) {
  if (ship?.driveDamaged) return 'drive';
  if (ship && ship.maxHull>0 && ship.hull>0 && ship.hull<HULL_LIMP_FRACTION*ship.maxHull) return 'hull';
  return null;
}

export const limpFactor=ship=>limpCause(ship)?LIMP_FACTOR:1;
