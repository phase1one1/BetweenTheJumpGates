// Staging host for contracts-terminal-edge.mjs (runs under Linux Node in WSL, started by startStagingHost).
// Args: <port> <staticRoot> <address> <controlDir>. Staging only moves the pilot, sets the campaign year and fills the hold
// for the supply order the pilot accepted. The board, the accept, the settlement and the result are the real paths.
import {serveStaging} from './lib/host.mjs';
import {combatRanks} from '../../packages/sim/pilot-record.mjs';

const site=(h,systemId,siteId)=>h.region.get(systemId).sites.find(entry=>entry.id===siteId);
await serveStaging({
  commands: {
    dock(cmd, h) {const s=site(h,cmd.systemId,cmd.siteId);h.place(h.pilotOf(),cmd.systemId,[s.x,s.y,s.z],{portId:cmd.siteId});return 'docked';},
    // A pilot of a given combat rank (contract opposition, pay and gear odds scale with it).
    rank(cmd, h) {(h.pilotOf().account.combatRecord??={}).kills=combatRanks[cmd.rank].kills;return 'rank '+cmd.rank;},
    // A pilot at a given contract level (the stored account field; never below the rank floor).
    level(cmd, h) {h.pilotOf().account.contractLevel=cmd.level;return 'level '+cmd.level;},
    // Destroy every ship of the active run's hostile groups (the contract's objective), so the real engine settles a success.
    killRaiders(cmd, h) {
      const run=h.region.missionGraph.runs.find(row=>row.stage==='active');let n=0;
      for(const [group,record] of Object.entries(run?.groups??{})){
        const world=h.region.get(record.systemId);
        for(const ship of world.traffic.filter(entry=>record.ids.includes(entry.id))){ship.hull=0;ship.armor=0;ship.shield=0;ship.destroyed=true;n++;}
      }
      return 'killed '+n;
    },
    year(cmd, h) {h.region.missionGraph.year=cmd.year;return 'year '+cmd.year;},
    // Give the pilot the goods of the accepted supply order (the starting state of "I bought them").
    fillHold(cmd, h) {
      const run=h.region.missionGraph.runs.find(row=>row.stage==='active'),objective=Object.values(run.definitionSnapshot.nodes)[0].objective,pilot=h.pilotOf();
      if(objective.commodityId==='ore')pilot.account.ore=objective.quantity;else(pilot.account.commodityCargo??={})[objective.commodityId]=objective.quantity;
      return 'hold filled with '+objective.quantity+' '+objective.commodityId;
    },
  },
  view: h => {const p=h.pilotOf();return p&&{docked:p.docked,portId:p.portId,standing:p.account.missionStanding};},
});
