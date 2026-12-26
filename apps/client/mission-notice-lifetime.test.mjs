import test from 'node:test';
import assert from 'node:assert/strict';
import {noticeOver,runStage} from './mission-notice-lifetime.mjs';

const model=(nodeTitle,status='active')=>({active:{runId:'r',nodeTitle,status}});

test('the debrief reminder ends at the dock',()=>{
  assert.equal(noticeOver({kind:'held'},{model:model('a'),docked:false}),false);
  assert.equal(noticeOver({kind:'held'},{model:model('a'),docked:true}),true);
});

test('a choice confirmation does not outlive the stage it led to',()=>{
  const notice={kind:'choice',runId:'r',docked:false,stage:runStage(model('Leave or stay'),'r')};
  assert.equal(noticeOver(notice,{model:model('Leave or stay'),docked:false}),false);
  assert.equal(noticeOver(notice,{model:model('The heavier ship'),docked:false}),true);
  assert.equal(noticeOver(notice,{model:model('Leave or stay','success'),docked:false}),true);
  assert.equal(noticeOver(notice,{model:{},docked:false}),true);
  assert.equal(noticeOver(notice,{model:model('Leave or stay'),docked:true}),true);
});
