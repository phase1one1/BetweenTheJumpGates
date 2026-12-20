// Staging host for convoy-gate-edge.mjs (Linux Node in WSL). Moves the pilot, sets the year, fills the hold for a supply order and
// brings the pilot and the convoy freighter to the first gate. The board, accept, escort objective and settlement are the real paths.
import {serveStaging} from './lib/host.mjs';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';
import {gateStop} from '../../packages/sim/mission-routes.mjs';

const site=(h,systemId,siteId)=>h.region.get(systemId).sites.find(entry=>entry.id===siteId);
await serveStaging({
  commands: {
    dock(cmd, h) {const s=site(h,cmd.systemId,cmd.siteId);h.place(h.pilotOf(),cmd.systemId,[s.x,s.y,s.z],{portId:cmd.siteId});return 'docked';},
    year(cmd, h) {h.region.missionGraph.year=cmd.year;return 'year '+cmd.year;},
    fillHold(cmd, h) {
      const run=h.region.missionGraph.runs.find(row=>row.stage==='active'&&/contract-supply/.test(row.definitionSnapshot.id)),objective=Object.values(run.definitionSnapshot.nodes)[0].objective,pilot=h.pilotOf();
      if(objective.commodityId==='ore')pilot.account.ore=objective.quantity;else(pilot.account.commodityCargo??={})[objective.commodityId]=objective.quantity;
      return 'hold filled with '+objective.quantity+' '+objective.commodityId;
    },
    toGate(cmd, h) {
      const run=h.region.missionGraph.runs.find(row=>row.stage==='active'&&/contract-convoy/.test(row.definitionSnapshot.id)),systemId=run.groups.relief.systemId,stop=gateStop(systemId);
      const ship=findMissionEntities(h.region,run,'relief')[0];Object.assign(ship,{x:stop[0],y:stop[1],z:stop[2]});
      h.place(h.pilotOf(),systemId,[stop[0]+120,stop[1],stop[2]-200],{yaw:0});
      return 'at the gate of '+systemId;
    },
  },
  view: h => {const p=h.pilotOf();return p&&{docked:p.docked,portId:p.portId};},
});
