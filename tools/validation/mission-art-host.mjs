// Staging host for mission-art-edge.mjs (runs under Linux Node in WSL, started by startStagingHost). Args: <port> <staticRoot> <address> <controlDir>.
// Staging only: it docks the pilot, resolves the Chapter 1 opener so the next missions are offered, and stores a finished-run result built by the
// real buildMissionResult from a run whose history is shaped like the engine's (node entries, then the choice taken there). The client, the
// resolver, the manifest and the result dialog are the real paths.
import {serveStaging} from './lib/host.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {buildMissionResult,storeMissionResult} from '../../packages/sim/mission-result.mjs';
import {generateMissionContracts} from '../../packages/sim/mission-contracts.mjs';
import {contractTemplateOf} from '../../packages/sim/mission-art.mjs';

const site=(h,systemId,siteId)=>h.region.get(systemId).sites.find(entry=>entry.id===siteId);
let serial=0;
await serveStaging({
  commands: {
    status() {return 'ok';},
    dock(cmd, h) {const s=site(h,cmd.systemId,cmd.siteId);h.place(h.pilotOf(),cmd.systemId,[s.x,s.y,s.z],{portId:cmd.siteId});return 'docked';},
    unlock(cmd, h) {const state=h.region.missionGraph;for(const id of cmd.resolved??[])if(!state.resolved.includes(id)){state.resolved.push(id);state.completed.push(id);}state.revision++;state.worldRevision++;return 'unlocked';},
    year(cmd, h) {const state=h.region.missionGraph;state.year=cmd.year;state.revision++;state.worldRevision++;return 'year';},
    // A finished generated contract of one template, through the real result builder.
    contractResult(cmd, h) {
      const definition=generateMissionContracts('art-check',2258,0,{flags:{}}).find(d=>contractTemplateOf(d.id)===cmd.template);
      const run={id:'art-contract-'+(++serial),definitionId:definition.id,title:definition.title,stage:cmd.stage??'success',history:[]};
      storeMissionResult(h.pilotOf().account,buildMissionResult({run,definition,credits:cmd.credits??90}));
      return run.id;
    },
    // steps: [[nodeId, choiceId], ...]; the last pair ends the mission in `stage`.
    result(cmd, h) {
      const definition=missionDefinitions.find(d=>d.id===cmd.missionId);
      const run={id:'art-check-'+(++serial),definitionId:definition.id,title:definition.title,stage:cmd.stage??'success',
        ...(cmd.epilogue&&{epilogue:cmd.epilogue}),history:cmd.steps.flatMap(([node,choice])=>[{node,at:0},{choice,consequence:definition.nodes[node]?.choices?.find(c=>c.id===choice)?.consequence??'',at:1}])};
      storeMissionResult(h.pilotOf().account,buildMissionResult({run,definition,credits:cmd.credits??120,items:cmd.items??[],licenses:cmd.licenses??[],reputation:cmd.reputation??[],pull:cmd.pull,consequences:[]}));
      return run.id;
    },
  },
  view: h => {const p=h.pilotOf();return p&&{docked:p.docked,portId:p.portId,art:p.account.missionResult?.art??null};},
});
