// The world a snapshot's shots and impacts come from, for the flight audio's "already heard" counters. Shot and impact ids
// count up per world (world.serial), so they only compare within one world. A hyperspace lane (its private weapons world,
// packages/sim/hyperspace-weapons.mjs) and an ambush or loot-site fight each number their own shots from 1 while the snapshot
// keeps the departure system's id: keyed by system alone, every lane shot looked older than the last one heard and played no sound.
export function audioWorldKey(state) {
  const hyper=state?.hyper;
  if(!hyper)return 'system:'+(state?.systemId ?? '');
  if(hyper.combat?.active)return 'fight:'+(hyper.combat.worldId ?? '')+':'+(state.systemId ?? '');
  return 'lane:'+(hyper.instance ?? '')+':'+(state.systemId ?? '');
}
