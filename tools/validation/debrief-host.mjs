// Staging host for debrief-edge.mjs (Linux Node in WSL). Stages a Coming of Shadows run at transportLost through the real orders:
// accept, jump the history to the berths choice, choose the list, wreck Ka'Dar, let the engine fail the escort.
import {serveStaging} from './lib/host.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionOrder,advanceMissionSystem,initializeMissionSystem} from '../../packages/sim/mission-system.mjs';
import {accountConsequences} from '../../packages/sim/consequences.mjs';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';

const id='ch2-coming-of-shadows';
await serveStaging({
  commands: {
    stage(cmd, h) {
      const pilot=h.pilotOf(),region=h.region,state=initializeMissionSystem(region,missionDefinitions);
      (accountConsequences(pilot.account).access.epsilon??=[]).push('blue');
      state.year=2259;state.resolved=missionDefinitions.filter(row=>row.id!==id).map(row=>row.id);
      h.place(pilot,'epsilon',[0,0,0],{portId:'station'});
      const order=extra=>{if(!missionOrder(region,pilot,{runId:state.runs.at(-1)?.id,runRevision:state.runs.at(-1)?.revision,...extra},missionDefinitions))throw Error(String(region.missionGraph.notice));};
      order({action:'accept',missionId:id,offerRevision:state.worldRevision});
      const run=state.runs.at(-1);run.node='berths';run.history=['war','leg1','leg2','platform','berths'].map((node,at)=>({node,at}));
      order({action:'choose',choiceId:'list'});
      for(const ship of findMissionEntities(region,run,'relief')){ship.hull=0;ship.destroyed=true;}
      advanceMissionSystem(region,.05,missionDefinitions);
      h.place(pilot,'narn',[0,60,-2000],{});
      return run.node;
    },
    // Land at the mission giver's berth (Babylon 5), as the pilot would after the failed escort.
    dock(cmd, h) {
      h.place(h.pilotOf(),'epsilon',[0,0,0],{portId:'station'});
      return 'docked';
    },
  },
  view: h => {const p=h.pilotOf();return p&&{docked:p.docked};},
});
