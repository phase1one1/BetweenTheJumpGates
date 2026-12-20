import assert from 'node:assert/strict';import {test} from 'node:test';
import {createRegion} from './regional.mjs';import {addPilot} from './flight.mjs';import {missionDefinitions as source} from '../../content/missions/index.mjs';import {initializeMissionSystem,missionOrder,missionSystemView} from './mission-system.mjs';import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
// P5 chapter 1: the pinned definition is 1.1 Midnight on the Firing Line (campaign-berth was merged into it). Its opening scene has one
// Continue option, so the run is ended by abandoning it.
test('v2 selected and active-run speakers match pinned node; completed outcome has no speaker',()=>{
 const definitions=structuredClone(source.filter(x=>x.id==='ch1-firing-line')),def=definitions.find(x=>x.id==='ch1-firing-line');def.nodes[def.start].speaker={name:'A guest',role:'Security officer',channel:'message'};
 const region=createRegion(),world=region.get('epsilon');attachMissionRewardAdapter(region);addPilot(world,'one','Pilot');const pilot=world.pilots.get('one');pilot.legalId='seat-one';Object.assign(pilot,{docked:true,portId:'station'});const state=initializeMissionSystem(region,definitions);
 assert.ok(missionOrder(region,pilot,{action:'accept',missionId:def.id,offerRevision:state.worldRevision},definitions));const run=state.runs.at(-1);let view=missionSystemView(region,pilot,definitions);assert.deepEqual(view.active.speaker,def.nodes[def.start].speaker);assert.deepEqual(view.activeRuns[0].speaker,view.active.speaker);
 assert.ok(missionOrder(region,pilot,{action:'abandon',runId:run.id,runRevision:run.revision},definitions));view=missionSystemView(region,pilot,definitions);assert.equal(view.active.status,'failure');assert.equal(view.active.speaker,undefined);assert.equal(view.activeRuns.length,0);
});
