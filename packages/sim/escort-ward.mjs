// A ship the pilot is escorting: a mission convoy member that is not hostile, is under way on a route and is not an `avoid` target.
// Leaf module (flight-combat.mjs and mission-scenarios.mjs both use it, so it imports nothing).
export const isEscortWard=ship=>!!ship.missionEntity&&!ship.missionHostile&&!!ship.missionRoute&&(!ship.missionRoute.independent||ship.missionRoute.gateDeparture)&&!ship.missionRetiring&&!ship.missionAttackGroup&&ship.missionRole!=='avoid';
