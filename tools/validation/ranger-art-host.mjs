// Staging host for ranger-art-edge.mjs (runs under Linux Node in WSL, started by startStagingHost). Args: <port> <staticRoot> <address> <controlDir>.
// Staging only: docks the pilot, opens the Ranger side arc (resolved episodes, year, order pull) and stores finished-run results built by the real
// buildMissionResult. The client, the resolver, the manifest and the result dialog are the real paths.
import {serveStaging} from './lib/host.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {buildMissionResult,storeMissionResult} from '../../packages/sim/mission-result.mjs';

const site=(h,systemId,siteId)=>h.region.get(systemId).sites.find(entry=>entry.id===siteId);
let serial=0;
await serveStaging({
  commands: {
    status() {return 'ok';},
    dock(cmd, h) {const s=site(h,cmd.systemId,cmd.siteId);h.place(h.pilotOf(),cmd.systemId,[s.x,s.y,s.z],{portId:cmd.siteId});return 'docked';},
    unlock(cmd, h) {const state=h.region.missionGraph;for(const id of cmd.resolved??[])if(!state.resolved.includes(id)){state.resolved.push(id);state.completed.push(id);}state.revision++;state.worldRevision++;return 'unlocked';},
    year(cmd, h) {const state=h.region.missionGraph;state.year=cmd.year;state.revision++;state.worldRevision++;return 'year';},
    // The Ranger approach needs a pilot who leans to order.
    pull(cmd, h) {h.pilotOf().account.pull={order:cmd.order??0,ambition:cmd.ambition??0};const state=h.region.missionGraph;state.revision++;state.worldRevision++;return 'pull';},
    // steps: [[nodeId, choiceId], ...]; the last pair ends the mission in `stage`.
    result(cmd, h) {
      const definition=missionDefinitions.find(d=>d.id===cmd.missionId);
      const run={id:'ranger-art-'+(++serial),definitionId:definition.id,title:definition.title,stage:cmd.stage??'success',
        ...(cmd.epilogue&&{epilogue:cmd.epilogue}),history:cmd.steps.flatMap(([node,choice])=>[{node,at:0},{choice,consequence:definition.nodes[node]?.choices?.find(c=>c.id===choice)?.consequence??'',at:1}])};
      storeMissionResult(h.pilotOf().account,buildMissionResult({run,definition,credits:cmd.credits??120,items:[],licenses:[],reputation:[],pull:cmd.pull,consequences:[]}));
      return run.id;
    },
  },
  view: h => {const p=h.pilotOf();return p&&{docked:p.docked,portId:p.portId,art:p.account.missionResult?.art??null};},
});
