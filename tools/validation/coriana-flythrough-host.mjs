// Disposable staging host: earlier campaign, offer and outbound journey are staged.
// From the Coriana gate onward, neither the battle nor the finale is staged.
import {serveStaging} from './lib/host.mjs';
import {stageNode} from './ch45-flythrough-stage.mjs';
import {arrival} from '../../packages/sim/mission-combat-flight.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionOrder} from '../../packages/sim/mission-system.mjs';
import {findMissionEntities,missionPilotKey} from '../../packages/sim/mission-scenarios.mjs';
import {locate} from '../../packages/sim/regional.mjs';

let runId,pilotId;
const view = h => {
  const graph=h.region.missionGraph,run=graph?.runs.find(item=>item.id===runId);
  if (!run) return null;
  const world=locate(h.region,pilotId),p=world?.pilots.get(pilotId),groups={};
  for (const group of Object.keys(run.groups ?? {})) groups[group] = findMissionEntities(h.region, run, group).map(s => ({
    id:s.id, name:s.name, hull:s.hullId, x:s.x, y:s.y, z:s.z, vx:s.vx, vy:s.vy, vz:s.vz, hp:s.hull, max:s.maxHull,
    dead:!!s.destroyed || s.hull <= 0, off:!!s.disabled, hostile:!!s.missionHostile,
    target:s.npcTarget ?? s.aggressor ?? null, departed:!!s.missionDeparted
  }));
  return {runId,node:run.node,stage:run.stage,elapsed:run.elapsed,history:run.history,eventTimes:run.eventTimes,
    revision:run.revision,notice:run.notice||graph.notice,strikes:run.scriptedStrikes,groups,
    detonations:['detonate','fallback','second-blast','second-blast-fallback'].filter(id=>run.receipts?.includes(run.id+':convergence:event:'+id)),
    flags:Object.fromEntries(Object.entries(graph.flags).filter(([key])=>['canon.ancientsDeparted','ch4.screenOutcome','ch4.coriana','ch4.patronAnswer'].includes(key))),
    pilotOnline:!!p&&(!h.region.missionOnline||h.region.missionOnline.has(missionPilotKey(p))),
    pilot:p&&{systemId:world.systemId,x:p.x,y:p.y,z:p.z,hull:p.hull,shield:p.shield,speed:p.speed,loadout:p.loadoutId}};
};
await serveStaging({view, commands:{
  stage(_cmd,h) {
    if(runId)throw Error('Stage once, before flying from the Coriana gate.');
    const staged=stageNode(h,{missionId:'ch4-into-the-fire',nodeId:'lift'});
    const run=staged.run,pilot=h.pilotOf();
    if(run.node !== 'families') throw Error('expected the pre-departure families scene, got '+run.node);
    const contact=run.definitionSnapshot.contact;
    h.place(pilot,contact.systemId,[0,0,0],{portId:contact.portId});
    const pick=run.definitionSnapshot.nodes.families.choices.find(c=>c.id==='go'&&c.next==='lift');
    if(!pick||!missionOrder(h.region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:pick.id},missionDefinitions))
      throw Error('families choice refused: '+h.region.missionGraph.notice);
    const gate=arrival(h.region,'coriana',null);
    h.place(pilot,'coriana',[gate.x,gate.y,gate.z],{yaw:Math.atan2(-gate.x,-gate.z),speed:gate.speed});
    pilotId=pilot.id;runId=run.id;
    return 'Accepted and departed; earlier campaign and interstellar journey staged. Pilot starts at Coriana gate.';
  },
  report(){return 'report';}
}});
