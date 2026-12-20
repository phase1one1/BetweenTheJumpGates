import assert from 'node:assert/strict';
import {test} from 'node:test';
import {hailedRows,flightPanelActions,sceneCardAnswers,debriefRetryHint} from './mission-flight-scenes.mjs';
import {resultPopDue} from './mission-result-ui.mjs';

const answer={action:'choose',choiceId:'a',id:'choice:a'},retry={action:'retryStep',id:'retry'},leave={action:'leave',id:'leave'};

test('only comms scenes open as an in-flight hail; a debrief waits at its berth',()=>{
  const comms={scene:{kind:'comms'}},debrief={scene:{kind:'landing',systemId:'epsilon',portId:'station',debrief:true,here:false}},landing={scene:{kind:'landing',here:true}};
  assert.deepEqual(hailedRows([debrief,comms,landing]),[comms]);
});

test('no Try again button in flight: not on the scene card, not in the flight panel',()=>{
  const row={actions:[answer,retry,leave,{action:'track',id:'track'}]};
  assert.deepEqual(sceneCardAnswers(row),[answer]);
  assert.deepEqual(flightPanelActions(row).map(a=>a.action),['track']);
  assert.deepEqual(flightPanelActions(undefined),[]);
});

test('a result never opens while the pilot is airborne',()=>{
  const result={runId:'r',credits:100};
  assert.equal(resultPopDue(result,{docked:false}),false);
  assert.equal(resultPopDue(result,{docked:undefined}),false);
  assert.equal(resultPopDue(result,{docked:true}),true);
  assert.equal(resultPopDue(undefined,{docked:true}),false);
});

test('a debrief with a retryable failed step points to the Journal; other cards do not',()=>{
  const debrief={scene:{kind:'landing',debrief:true},actions:[answer,retry]};
  assert.match(debriefRetryHint(debrief),/Try again from the Journal/);
  assert.equal(debriefRetryHint({...debrief,actions:[answer]}),'','no retry, no hint');
  assert.equal(debriefRetryHint({...debrief,actions:[answer,{...retry,enabled:false}]}),'','a disabled retry gives no hint');
  assert.equal(debriefRetryHint({scene:{kind:'landing'},actions:[answer,retry]}),'','an ordinary landing scene gives no hint');
  assert.equal(debriefRetryHint({scene:{kind:'comms'},actions:[answer,retry]}),'','an in-flight card gives no hint');
});
