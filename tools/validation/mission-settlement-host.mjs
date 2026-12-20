// Disposable Ship of Tears setup: only the combat boundary is staged.
import assert from 'node:assert/strict';
import {serveStaging} from './lib/host.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {advanceMissionSystem,missionOrder} from '../../packages/sim/mission-system.mjs';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';
import {place,prepare} from '../../packages/sim/mission-autoplay-support.mjs';
import {DISABLE_HULL_FRACTION,resolvePrizeDamage} from '../../packages/sim/boarding.mjs';

const definition=missionDefinitions.find(m=>m.id==='ch3-ship-of-tears');
let run,courier;
await serveStaging({commands:{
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
    for(const escort of findMissionEntities(region,run,'hired-guns')) escort.destroyed=true;
    const previousHull=courier.hull;
    courier.hull=courier.maxHull*DISABLE_HULL_FRACTION;
    courier.shield=courier.armor=0;
    assert.ok(resolvePrizeDamage(world,courier,previousHull));
    world.randomPrize=()=>0; // Deterministic breach; normal range and hold still apply.
    return 'disabled courier at boarding range';
  },
  report(){return 'snapshot';},
},view:host=>{
  const pilot=host.pilotOf();
  return run&&{node:run.node,stage:run.stage,boardingState:courier?.boardingState,
    credits:pilot.account.credits,receipts:(pilot.account.missionReceipts??[]).filter(r=>r.runId===run.id),
    system:host.worldOf(pilot)?.systemId};
}});
