// Staging host for scene-scoped-edge.mjs (Linux Node in WSL). Starts chapter 2 mission 2.3 through the real accept and choose orders, takes the
// declare fork (the occupation customs ship spawns at Narn), parks the pilot in view of it, then moves the run on to the clinic scene.
import {serveStaging} from './lib/host.mjs';
import {missionOrder,advanceMissionSystem} from '../../packages/sim/mission-system.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';

const twilight=missionDefinitions.find(entry=>entry.id==='ch2-twilight');
await serveStaging({
  commands: {
    stage(cmd, h) {
      const pilot=h.pilotOf(),graph=h.region.missionGraph,needs=twilight.requirements??{};
      graph.year=Math.max(graph.year,needs.minYear??2258);
      for(const id of [...(needs.resolved??[]),...(needs.completed??[])]){if(!graph.resolved.includes(id))graph.resolved.push(id);if(!graph.completed.includes(id))graph.completed.push(id);}
      const s=h.region.get(twilight.contact.systemId).sites.find(entry=>entry.id===twilight.contact.portId);
      h.place(pilot,twilight.contact.systemId,[s.x,s.y,s.z],{portId:twilight.contact.portId});
      if(!missionOrder(h.region,pilot,{action:'accept',missionId:twilight.id,offerRevision:graph.worldRevision},missionDefinitions))throw Error(graph.notice);
      const run=graph.runs.at(-1),loader=Object.keys(twilight.nodes).find(id=>twilight.nodes[id].choices?.some(entry=>entry.id==='load'));
      run.node=loader;run.history.push({node:loader,at:0});
      if(!missionOrder(h.region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'load'},missionDefinitions))throw Error(graph.notice);
      run.node='surrender';run.history.push({node:'surrender',at:0});
      h.place(pilot,'narn',[0,40,500],{yaw:0});
      if(!missionOrder(h.region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'declare'},missionDefinitions))throw Error(graph.notice);
      h.place(pilot,'narn',[0,40,1500],{yaw:0});
      return 'node '+run.node;
    },
    clinic(cmd, h) {
      const run=h.region.missionGraph.runs.at(-1);run.node='clinic';run.history.push({node:'clinic',at:1});
      return 'node '+run.node;
    },
    ship(cmd, h) {
      const run=h.region.missionGraph.runs.at(-1),ship=findMissionEntities(h.region,run,'duty-post')[0];
      return ship&&{x:Math.round(ship.x),z:Math.round(ship.z),speed:Math.round(ship.speed),status:ship.status,retiring:!!ship.missionRetiring};
    },
  },
  view: h => {const p=h.pilotOf();return p&&{x:Math.round(p.x),z:Math.round(p.z)};},
});
