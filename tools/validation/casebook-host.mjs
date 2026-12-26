// Staging host for casebook-edge.mjs, under Linux Node in WSL, started by startStagingHost. Args: <port> <staticRoot> <address> <controlDir>.
// The game is the real one with the two made-up cases of venue-case-support.mjs beside the real news. Staging only docks the pilot.
import {serveStaging} from './lib/host.mjs';
import {fixtureCatalogue} from '../../packages/sim/venue-case-support.mjs';

await serveStaging({
  commands: {
    cases(cmd, h) {h.region.wordCatalogue=fixtureCatalogue();h.region.missionGraph.revision++;return 'cases on';},
    dock(cmd, h) {const s=h.region.get(cmd.systemId).sites.find(entry=>entry.id===cmd.siteId);h.place(h.pilotOf(),cmd.systemId,[s.x,s.y,s.z],{portId:cmd.siteId});return 'docked';},
    status() {return 'ok';},
  },
  view: h => {const p=h.pilotOf();return p&&{portId:p.portId,cases:p.account.word?.cases??null,standing:p.account.missionStanding??null,credits:p.account.credits};},
});
