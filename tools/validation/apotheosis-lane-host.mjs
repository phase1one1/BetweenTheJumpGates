// Staging host for apotheosis-lane-edge.mjs (runs under the pinned Linux Node in WSL, started by startStagingHost).
// Accepts the real 4.1 Falling Toward Apotheosis through the real mission order and walks it to `gate` (choices by missionOrder, travel and
// dock by placing the pilot at the objective, as a flown run arrives), then holds the pilot beside the lift lane so the transports climb past.
// Commands: setup, advance (one step toward `gate`), watch {at,toward}, report. Staging only: the transports are made invulnerable so the
// frames show their movement, not the fight.
import {serveStaging} from './lib/host.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionOrder} from '../../packages/sim/mission-system.mjs';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';
import {applyAccessChanges} from '../../packages/sim/consequences.mjs';

const chapters123=['ch1-firing-line','ch1-mind-war','ch1-chrysalis','ch2-geometry','ch2-coming-of-shadows','ch2-twilight','ch3-severed-dreams','ch3-ship-of-tears','ch3-shadow-dancing'];
const wards=['coop-long-tare','coop-second-shift','coop-night-scale'];
let run=null;
await serveStaging({
  view:h=>{
    if(!h.region||!run)return null;
    const world=h.region.get('kar_desh_belt'),gate=world.gate;
    const ships=wards.flatMap(g=>run.groups[g]?findMissionEntities(h.region,run,g):[]);
    return {node:run.node,stage:run.stage,elapsed:Math.round(run.elapsed??0),
      ships:ships.map(s=>({name:s.name,status:s.status,gate:Math.round(Math.hypot(s.x-gate.x,s.y-gate.y,s.z-gate.z)),speed:Math.round(s.speed??0),through:!!s.missionGateDone}))};
  },
  commands:{
    setup(cmd,h){
      const pilot=h.pilotOf(),state=h.region.missionGraph;
      state.year=2261;state.resolved=[...new Set([...(state.resolved??[]),...chapters123])];
      applyAccessChanges(pilot.account,[{kind:'access',stationId:'epsilon',zone:'command',grant:true}]);
      h.place(pilot,'epsilon',[0,0,0],{portId:'station'});
      if(!missionOrder(h.region,pilot,{action:'accept',missionId:'ch4-apotheosis',offerRevision:state.worldRevision},missionDefinitions))throw Error('accept refused: '+state.notice);
      run=state.runs.at(-1);Object.assign(pilot,{hull:99999,maxHull:99999});
      return 'accepted';
    },
    advance(cmd,h){
      const pilot=h.pilotOf(),node=run.definitionSnapshot.nodes[run.node],o=node.objective;
      if(o.type==='choice'){
        if(node.at)h.place(pilot,node.at.systemId,[0,0,0],{portId:node.at.portId});
        const choiceId=run.node==='decideN'?'list':node.choices[0].id;
        if(!missionOrder(h.region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId},missionDefinitions))throw Error('choice refused');
        return 'chose '+choiceId;
      }
      if(o.type==='travel')h.place(pilot,o.systemId,o.position);
      if(o.type==='dock')h.place(pilot,o.systemId,[0,0,0],{portId:o.portId});
      return 'placed for '+run.node;
    },
    watch(cmd,h){
      const pilot=h.pilotOf(),[x,y,z]=cmd.at,[tx,ty,tz]=cmd.toward,dx=tx-x,dy=ty-y,dz=tz-z;
      h.place(pilot,'kar_desh_belt',[x,y,z],{yaw:Math.atan2(dx,dz)});Object.assign(pilot,{pitch:Math.atan2(dy,Math.hypot(dx,dz)),hull:99999,maxHull:99999,shield:99999});
      for(const g of wards)for(const s of run.groups[g]?findMissionEntities(h.region,run,g):[])s.invulnerable=true;
      return 'watching';
    },
    report(){return 'report';},
  },
});
