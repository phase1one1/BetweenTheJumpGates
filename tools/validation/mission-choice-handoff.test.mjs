import test from 'node:test';
import assert from 'node:assert/strict';
import {choiceFlightHandoff} from '../../apps/client/mission-choice-handoff.mjs';
const pending={runId:'evacuation',revision:3};
const current=(revision,type='escort',runId='evacuation',status='active')=>({revision,active:{runId,objectiveType:type,status}});
test('an acknowledged physical or wait stage returns an airborne chooser to flight',()=>{
 for(const type of ['travel','dock','destroy','disable','escort','deliver','smuggle','scan','wait','all','any'])assert.equal(choiceFlightHandoff(pending,current(4,type),{open:true,docked:false}),'flight');
});
test('unacknowledged or rejected choices keep their dialog, while dialogue/terminal screens stay open',()=>{
 assert.equal(choiceFlightHandoff(pending,current(3),{open:true,docked:false}),'wait');
 assert.equal(choiceFlightHandoff(pending,current(4,'choice'),{open:true,docked:false}),'clear');
 for(const type of ['success','failure','reward',undefined])assert.equal(choiceFlightHandoff(pending,{revision:4,active:{runId:'evacuation',status:'active',objectiveType:type}},{open:true,docked:false}),'clear');
 for(const status of ['paused','success','failure',undefined])assert.equal(choiceFlightHandoff(pending,{revision:4,active:{runId:'evacuation',status,objectiveType:'escort'}},{open:true,docked:false}),'clear');
 assert.equal(choiceFlightHandoff(pending,{revision:4,active:null},{open:true,docked:false}),'clear');
});
test('manual close and replaced runs clear pending intent; docked pilots return to port only',()=>{
 assert.equal(choiceFlightHandoff(pending,current(4),{open:false,docked:false}),'clear');
 assert.equal(choiceFlightHandoff(pending,current(4,'escort','another'),{open:true,docked:false}),'clear');
 assert.equal(choiceFlightHandoff(pending,current(4),{open:true,docked:true}),'port');
 assert.equal(choiceFlightHandoff(undefined,current(4),{open:true,docked:false}),'none');
});

test('v2 handoff waits for selected run revision, not unrelated world updates',()=>{
 const pending={runId:'r',runRevision:4};const model={revision:99,active:{runId:'r',revision:4,status:'active',objectiveType:'travel'}};
 assert.equal(choiceFlightHandoff(pending,model,{open:true,docked:false}),'wait');model.active.revision=5;assert.equal(choiceFlightHandoff(pending,model,{open:true,docked:false}),'flight');
});
