// Staging host for cases-real-edge.mjs, under Linux Node in WSL, started by startStagingHost. Args: <port> <staticRoot> <address> <controlDir>.
// `hold` puts a pilot in the year of one real gossip case, with its clues heard; `road` gives them the private road of case 3.
import {serveStaging} from './lib/host.mjs';
import {cases as venueCases} from '../../content/systems/word/cases/index.mjs';
import {venueWord} from '../../content/systems/venue-word.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';

await serveStaging({
  commands: {
    hold(cmd, h) {
      const entry=venueCases.find(row=>row.id===cmd.id),graph=h.region.missionGraph,p=h.pilotOf();
      graph.year=entry.years[0];graph.resolved=missionDefinitions.filter(row=>row.kind==='campaign'&&row.chapter<=entry.chapter).map(row=>row.id);
      const news=venueWord.filter(row=>!row.conflict&&row.tell?.length&&row.years?.[0]===entry.years[0]).slice(0,2);// other news, below the case
      p.account.word={held:Object.fromEntries([...entry.clues,...news].map(row=>[row.id,{at:entry.years[0]}])),cases:{[entry.id]:{tries:0,hints:[]}}};graph.revision++;
      return entry.title;
    },
    road(cmd, h) {h.pilotOf().account.roads=[[cmd.from,cmd.to]];return 'road on';},
    dock(cmd, h) {const s=h.region.get(cmd.systemId).sites.find(entry=>entry.id===cmd.siteId);h.place(h.pilotOf(),cmd.systemId,[s.x,s.y,s.z],{portId:cmd.siteId});return 'docked';},
    status() {return 'ok';},
  },
  view: h => {const p=h.pilotOf();return p&&{portId:p.portId,cases:p.account.word?.cases??null};},
});
