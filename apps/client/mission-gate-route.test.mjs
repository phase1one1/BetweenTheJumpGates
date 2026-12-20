import assert from 'node:assert/strict';
import {test} from 'node:test';
import {chapterTwoMissions} from '../../content/missions/chapter2.mjs';
import {addPilot} from '../../packages/sim/flight.mjs';
import {createRegion,regionalState,plotCourse,requestJump} from '../../packages/sim/regional.mjs';
import {missionNavigationObjective} from './mission-navigation.mjs';
import {itinerary} from './chart-routes.mjs';
import {missionGateAction} from './mission-gate-route.mjs';

const mission=chapterTwoMissions.find(row=>row.id==='ch2-twilight');

for(const [node,origin] of [['narnApproach','epsilon'],['homeward','narn']]) {
  test('mission gate action plots the complete 2.3 '+node+' course',()=>{
    const region=createRegion(),world=region.get(origin);
    addPilot(world,'pilot','Pilot');
    const pilot=world.pilots.get('pilot');
    const authored=mission.nodes[node].objective;
    const objective=missionNavigationObjective({runId:'replay',objectiveType:authored.type,systemId:authored.systemId,siteId:authored.portId});
    const state=regionalState(region,'pilot');
    const path=itinerary(origin,objective.systemId,state.routes);
    assert.ok(path.length>2);
    const action=missionGateAction({state,objective,selected:path[1],missionSelected:true});
    assert.deepEqual(action,{type:'plotCourse',destination:authored.systemId});
    assert.equal(plotCourse(world,'pilot',{destination:action.destination}),true);
    assert.equal(pilot.course.destination,authored.systemId);
    assert.ok(pilot.course.path.length>2);
    assert.ok(pilot.gateStage?.armed);
  });
}

test('manual route, override, existing course and unreachable objective retain gate requests',()=>{
  const region=createRegion(),world=region.get('narn');
  addPilot(world,'pilot','Pilot');
  const state=regionalState(region,'pilot'),objective={systemId:'epsilon'};
  const selected=itinerary('narn','epsilon',state.routes)[1];
  const options={state,objective,selected,missionSelected:true};
  const gate={type:'jumpRequest',destination:selected};
  assert.deepEqual(missionGateAction({...options,missionSelected:false}),gate);
  assert.deepEqual(missionGateAction({...options,waypointOverride:'gate'}),gate);
  assert.deepEqual(missionGateAction({...options,selected:state.routes.find(r=>r.destination!==selected).destination}),
    {type:'jumpRequest',destination:state.routes.find(r=>r.destination!==selected).destination});
  assert.deepEqual(missionGateAction({...options,state:{...state,routes:[]}}),gate);
  assert.equal(plotCourse(world,'pilot',{destination:'epsilon'}),true);
  const current=regionalState(region,'pilot');
  const action=missionGateAction({...options,state:current});
  assert.deepEqual(action,gate);
  requestJump(world,'pilot',{destination:action.destination});
  assert.equal(world.pilots.get('pilot').course.destination,'epsilon');
});

test('local escort jumpTo uses its onward destination and a single hop stays a jump request',()=>{
  const region=createRegion(),world=region.get('narn');
  addPilot(world,'pilot','Pilot');
  const state=regionalState(region,'pilot'),path=itinerary('narn','epsilon',state.routes);
  const options={state,objective:{systemId:'narn',jumpTo:'epsilon'},selected:path[1],missionSelected:true};
  assert.deepEqual(missionGateAction(options),{type:'plotCourse',destination:'epsilon'});
  assert.deepEqual(missionGateAction({...options,objective:{systemId:path[1]}}),{type:'jumpRequest',destination:path[1]});
});
