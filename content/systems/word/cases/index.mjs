// Cases: gossip the pilot has to work out (spec 11.8). One file per case beside this one, listed here in the order of the seasons; the shape
// is in docs/plans/gossip-puzzles.md and packages/sim/venue-case-validation.mjs checks it.
// These files hold the answers. Only the server reads them: nothing the client imports may lead here (venue-case.test.mjs checks), so
// content/systems/venue-word.mjs, which the Journal does import, must not mention them.
import raiderYard from './raider-yard.mjs';
import whoWrites from './who-writes.mjs';
import quietRoad from './quiet-road.mjs';
import wordForMars from './word-for-mars.mjs';
import itIsntThem from './it-isnt-them.mjs';

export const cases=[raiderYard,whoWrites,quietRoad,wordForMars,itIsntThem];
