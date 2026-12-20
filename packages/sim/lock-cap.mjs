// The shared lock-range limit (hyperspace-pull.mjs hyperLockRangeM): a ship flown on a hyperspace lane carries `hyperLockRangeM`; a ship in
// normal space has none and is limited only by its weapon's own range. The player's findLock (player-fire.mjs) and the NPC guided
// launches (npc-firing.mjs) both ask here, so players and NPCs share one rule.
export const lockCapOf=ship=>Number.isFinite(ship?.hyperLockRangeM)?ship.hyperLockRangeM:Infinity;
