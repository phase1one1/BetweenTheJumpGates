// Disposable staging for the desktop boarding cue check. Combat is covered by the flown simulation test.
import assert from 'node:assert/strict';
import {serveStaging} from './lib/host.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {advanceMissionSystem,missionOrder} from '../../packages/sim/mission-system.mjs';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';
import {place,prepare} from '../../packages/sim/mission-autoplay-support.mjs';
import {DISABLE_HULL_FRACTION,resolvePrizeDamage} from '../../packages/sim/boarding.mjs';

const definition=missionDefinitions.find(mission=>mission.id==='ch3-ship-of-tears');
let run,courier;
await serveStaging({
  commands:{
    stage(_command,host){
      const {region}=host,pilot=host.pilotOf(),graph=prepare(region,definition,pilot);
      place(region,pilot,definition.contact.systemId,{portId:definition.contact.portId});
      const order=request=>assert.ok(missionOrder(region,pilot,request,missionDefinitions),graph.notice);
      order({action:'accept',missionId:definition.id,offerRevision:graph.worldRevision});
      run=graph.runs.at(-1);
      order({action:'choose',runId:run.id,runRevision:run.revision,choiceId:'go'});
      place(region,pilot,definition.nodes.intercept.enterOnArrival,{position:[0,0,0]});
      advanceMissionSystem(region,.1,missionDefinitions);
      assert.equal(run.node,'intercept');
      [courier]=findMissionEntities(region,run,'ledger-nine');
      const world=region.get('riftwatch');
      host.place(pilot,world.systemId,[courier.x,courier.y,courier.z-120]);
      for(const escort of findMissionEntities(region,run,'hired-guns'))escort.destroyed=true;
      const previousHull=courier.hull;
      courier.hull=courier.maxHull*DISABLE_HULL_FRACTION;
      courier.shield=courier.armor=0;
      assert.ok(resolvePrizeDamage(world,courier,previousHull));
      // Hold the breach roll fixed for a crisp desktop assertion. Eligibility and the time in range still apply.
      world.randomPrize=()=>0;
      return courier.name;
    },
    report(){return 'report';},
  },
  view:()=>run&&{node:run.node,boardingState:courier?.boardingState},
});
