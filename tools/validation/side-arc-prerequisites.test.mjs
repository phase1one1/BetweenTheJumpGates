import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion} from '../../packages/sim/regional.mjs';
import {addPilot} from '../../packages/sim/flight.mjs';
import {initializeMissionSystem,missionOrder} from '../../packages/sim/mission-system.mjs';
import {legacyMissionDefinitions as missionDefinitions} from '../../packages/sim/fixtures/mission-catalog-pre-canon.mjs';

// Only eligibility is staged; this is not flight or proof of earned history.
test('all 12 side offers respect date and fail-forward prerequisite',()=>{
 const missions=missionDefinitions.filter(m=>['techno-mage-','telepath-','culture-'].some(prefix=>m.id.startsWith(prefix)));assert.equal(missions.length,12);
 for(const mission of missions){
  const region=createRegion(), world=region.get(mission.contact.systemId);
  addPilot(world,'side-test','Side test');const p=world.pilots.get('side-test');
  Object.assign(p,{docked:true,portId:mission.contact.portId});
  initializeMissionSystem(region,missionDefinitions);
  const state=()=>region.missionGraph;
  state().year=mission.requirements.minYear-1;
  state().resolved=[...(mission.requirements.resolved??[])];
  assert.equal(!!missionOrder(region,p,{action:'accept',missionId:mission.id},missionDefinitions),false,mission.id+' accepted before its year');
  state().year=mission.requirements.minYear;
  if(mission.requirements.resolved?.length){
   state().resolved=[];
   assert.equal(!!missionOrder(region,p,{action:'accept',missionId:mission.id},missionDefinitions),false,mission.id+' accepted without resolved predecessor');
   state().resolved=[...mission.requirements.resolved];
   assert.equal(state().completed.length,0,'Fixture must not claim a predecessor victory');
  }
  assert.equal(!!missionOrder(region,p,{action:'accept',missionId:mission.id},missionDefinitions),true,mission.id+' did not accept after eligible resolved predecessor');
  assert.equal(state().runs.at(-1).definitionSnapshot.version,mission.version);
 }
});


