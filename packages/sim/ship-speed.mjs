// Owner decision 2026-11-27: every ship (player hulls and NPC craft) flies 25 percent faster than the original tuning, and
// rated thrust rises by the same factor so acceleration still feels as brisk. Hyperspace lane timing is separate (the ship
// rides the beam; hullTrimOf reads the hull's authored speed, which is not scaled) and is unchanged.
export const shipSpeedScale=1.25;
