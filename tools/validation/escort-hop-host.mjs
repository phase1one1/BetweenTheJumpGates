// Staging host for escort-hop-edge.mjs (Linux Node in WSL). Accepts a real generated two-jump escort contract through missionOrder with the
// same board the server builds (seed, year, epoch, flags), then brings the pilot and the freighter to the first gate. The jumps, the ward's
// gate crossing and the HUD's jump route are the real paths.
import {serveStaging} from './lib/host.mjs';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';
import {gateStop} from '../../packages/sim/mission-routes.mjs';
import {generateMissionContracts} from '../../packages/sim/mission-contracts.mjs';
import {missionOrder} from '../../packages/sim/mission-system.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';

const run=h=>h.region.missionGraph.runs.find(row=>row.stage==='active'&&/contract-convoy/.test(row.definitionSnapshot.id));
const ward=h=>{const r=run(h);return r&&findMissionEntities(h.region,r,'relief')[0];};
await serveStaging({
  commands: {
    accept(cmd, h) {
      const g=h.region.missionGraph;g.year=cmd.year;g.worldRevision++;g.revision++;
      const board=generateMissionContracts(h.region.get('epsilon').incidentSeed||'epsilon',g.year,g.contractEpoch??0,{flags:g.flags});
      const convoys=board.filter(entry=>entry.contract?.variant==='convoy'&&entry.contract.jumps===2);
      const def=convoys.find(entry=>entry.contract.route[0]==='epsilon')??convoys[0];
      if(!def)return {none:true};
      const pilot=h.pilotOf(),site=h.region.get(def.contact.systemId).sites.find(entry=>entry.id===def.contact.portId);
      h.place(pilot,def.contact.systemId,[site.x,site.y,site.z],{portId:def.contact.portId});
      pilot.account.credits=Math.max(pilot.account.credits??0,5000);
      const ok=missionOrder(h.region,pilot,{action:'accept',missionId:def.id,offerRevision:g.worldRevision},[...missionDefinitions,...board]);
      return {ok,notice:g.notice??null,id:def.id,route:def.contract.route};
    },
    toGate(cmd, h) {
      const r=run(h),systemId=r.groups.relief.systemId,stop=gateStop(systemId);
      Object.assign(ward(h),{x:stop[0],y:stop[1],z:stop[2]});
      h.place(h.pilotOf(),systemId,[stop[0]+120,stop[1],stop[2]-200],{yaw:0});
      return 'at the gate of '+systemId;
    },
    status(cmd, h) {const r=run(h),w=ward(h),p=h.pilotOf();return r?{node:r.node,wardSystem:r.groups.relief.systemId,atGate:!!w?.missionAtGate,gateRun:!!w?.missionGateRun,pilotSystem:h.worldOf(p)?.systemId,jump:!!p.jump}:{none:true};},
  },
  view: h => {const p=h.pilotOf();return p&&{docked:p.docked,portId:p.portId};},
});
