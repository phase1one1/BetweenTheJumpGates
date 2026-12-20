import {test} from 'node:test';
import assert from 'node:assert/strict';
import {missionGuidance} from './mission-guidance.mjs';
test('mission guidance reflects enrollment, choices and only own proven shipment custody',()=>{
 const row={runId:'r',joined:false,objectiveType:'deliver'};
 assert.match(missionGuidance(row,{}),/Join/);
 row.joined=true;assert.match(missionGuidance(row,{account:{missionCargo:{runId:'r'}}}),/You carry/);
 assert.match(missionGuidance(row,{account:{missionCargo:{runId:'other'}}}),/If another pilot/);
 row.objectiveType='choice';assert.match(missionGuidance(row,{}),/answer the scene/);assert.doesNotMatch(missionGuidance(row,{}),/Missions/);
 row.objectiveType='escort';assert.match(missionGuidance(row,{}),/shared objective/);
 row.objectiveType='all';assert.match(missionGuidance(row,{account:{missionCargo:{runId:'r'}}}),/You carry/);
 assert.match(missionGuidance(row,{}),/If another pilot/);
});

test('v2 guidance separates helper commitment from shared reward eligibility',()=>{
 const row={policyVersion:2,runId:'r',joined:false,objectiveType:'escort'};assert.match(missionGuidance(row,{}),/Join this mission/);row.joined=true;row.objectiveType='choice';assert.match(missionGuidance(row,{}),/helping pilot/);row.objectiveType='deliver';assert.match(missionGuidance(row,{account:{missionCargo:{runId:'r'}}}),/You carry/);
});
