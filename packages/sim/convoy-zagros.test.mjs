// Zagros lane regression. Stage the pilot at the departure marker, then drive
// the real launch and objective checks without simulating the intersystem trip.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';

function launch(){
  const mission=missionDefinitions.find(d=>d.id==='convoy-zagros'),region=createRegion();
  attachMissionRewardAdapter(region);
  const home=region.get(mission.contact.systemId),world=region.get('zagros');
  addPilot(home,'p','Pilot');
  const pilot=home.pilots.get('p');
  Object.assign(pilot,{legalId:'seat',docked:true,portId:mission.contact.portId,speed:0});
  region.missionOnline=new Set([pilot.legalId]);
  const state=initializeMissionSystem(region,missionDefinitions);
  state.year=2259;state.resolved=['convoy-clinic-stock'];
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:mission.id,offerRevision:state.worldRevision},missionDefinitions),state.notice);
  const run=state.runs.at(-1),step=()=>advanceMissionSystem(region,.05,missionDefinitions);
  home.pilots.delete(pilot.id);world.pilots.set(pilot.id,pilot);
  Object.assign(pilot,{docked:false,portId:null});
  [pilot.x,pilot.y,pilot.z]=mission.nodes.reach.objective.position;
  for(let i=0;i<60&&run.node!=='escort';i++)step();
  assert.equal(run.node,'escort');
  step();
  const ships=group=>findMissionEntities(region,run,group);
  const [lead]=ships('zagros-lead'),[raider]=ships('zagros-lane-raiders'),haulers=ships('zagros-haulers');
  assert.equal(lead.missionHostile,true);
  assert.equal(lead.aggressor,pilot.id);
  assert.equal(raider.missionHostile,true);
  assert.ok(haulers.some(ship=>ship.id===raider.npcTarget),'the pursuit survives the launch handoff');
  const arrive=()=>{
    const lane=mission.nodes.escort.objective.objectives.find(item=>item.type==='escort').destination;
    [pilot.x,pilot.y,pilot.z]=lane;
    [haulers[0].x,haulers[0].y,haulers[0].z]=lane;
  };
  return {run,step,lead,haulers,arrive};
}

test('Zagros needs the lead raider stopped and one operational hauler, not a full clear',()=>{
  const {run,step,lead,haulers,arrive}=launch();
  haulers[1].disabled=true;
  arrive();step();
  assert.equal(run.node,'escort');
  lead.disabled=true;step();
  assert.equal(run.node,'delivered');
});

test('Zagros fails if both haulers are lost even after the leader goes down',()=>{
  const {run,step,lead,haulers}=launch();
  lead.destroyed=true;lead.hull=0;
  step();assert.equal(run.node,'escort');
  for(const ship of haulers)ship.disabled=true;
  step();assert.equal(run.node,'lost');
});

test('an uncleared lane times out even if the haulers arrive',()=>{
  const {run,step,arrive}=launch();
  arrive();run.elapsed=run.definitionSnapshot.nodes.escort.timeout;
  step();assert.equal(run.node,'lost');
});
