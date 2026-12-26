// P5 chapter 5 (2262 · The Wheel of Fire): the last chapter, re-planned on Season 5 (docs/plans/chapters/ch5-season5.md, accepted by the
// owner 2026-12-05; design cards in docs/missions/ch5/). Seven story missions, in this order:
//   5.0 The Cheap Seats turns the year: the battle of "A View from the Gallery", flown against the station's hull;
//   5.1 A Tragedy of Telepaths: the telepaths sealed in Brown Sector (it also turns the year, for a save that never saw 5.0);
//   5.2 The Lady in the Veil (veil.mjs): Na'Toth out of the palace, beneath a dark Centauri column. Who is flying those ships?
//   5.3 The Ragged Edge: Garibaldi and G'Kar in Drazi space, the first look inside a raider (nobody aboard) and the shrouded dark ship (the finale's lesson);
//   5.4 No Answer (no-answer.mjs): the Alliance blames the Centauri, and the war starts at one jumpgate;
//   5.5 Movements of Fire and Shadow: the courier, the pod, Vir home through the blockade;
//   5.6 The Fall of Centauri Prime, the chapter and campaign finale: the crewless line over a burning Centauri Prime, the dark ship in the
//       moon's shadow, the President's descent and Londo's crowning; then the coda (the departures, the escort to Minbar, Delenn's slate,
//       the last fork and the 2281 frames), moved here from the retired 'Objects at Rest' with the same node ids, choice ids and flag.
// Side story S8, A place at the remembrance.
//
// Engine: timed events `trigger:{kind:'elapsed'}`, `groupDeparted`, `bodyStrike`; ch4 designation, battle, cripple, ward and hailBurst;
// ch5 items C1 `shrouded` (mission-shroud.mjs), C2 `withdrawAt` (mission-withdraw.mjs), C3 the `down` objective and the `resolved`
// predicate, C4 the covered ward without a cripple. The dark ship is never destroyed: it withdraws, and the crewless line dies with it.
// Voices are capped at three per node, so each ledger page that has more than three flag variants is two Continue nodes (the
// slate's left and right side: pageX and pageXMore).
// One file per mission; what they share is in ch5-shared.mjs.
import {cheapSeats} from './ch5-cheap-seats.mjs';
import {tragedy} from './ch5-tragedy.mjs';
import {raggedEdge} from './ch5-ragged-edge.mjs';
import {movements} from './ch5-movements.mjs';
import {fall} from './ch5-fall.mjs';
import {objectsAtRest} from './ch5-objects-at-rest.mjs';
import {remembrance} from './side-remembrance.mjs';
export {zagrosRaid} from './ch5-ragged-edge.mjs';
export {fallOrbit} from './ch5-fall.mjs';

export const chapterFiveMissions=[cheapSeats,tragedy,raggedEdge,movements,fall,objectsAtRest,remembrance];
