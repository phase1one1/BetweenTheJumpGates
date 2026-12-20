import assert from 'node:assert/strict';
import {test} from 'node:test';
import {roleColors,roleOf,scanReadout,createScanWarning} from './mission-roles.mjs';
import {missionNavigationEntity} from './mission-navigation.mjs';

const detection=(over={})=>({entityId:'s',range:420,warnRange:630,distance:1000,edge:580,inside:false,progress:0,name:'Riftwatch inspection cutter',...over});

test('role colours are distinct and only the three derived roles are recognised', () => {
  assert.equal(new Set(Object.values(roleColors)).size,3);
  assert.equal(roleOf({missionRole:'protect'}),'protect');assert.equal(roleOf({missionRole:'toString'}),undefined);assert.equal(roleOf({}),undefined);
});

test('standing down clears a generic attack marker while preserving an explicit mission action',()=>{
  const contact={missionRole:'target',stoodDown:true};
  assert.equal(roleOf(contact),undefined);
  assert.equal(roleOf({...contact,missionAction:'Put down'}),undefined);
  assert.equal(roleOf({...contact,missionAction:'Board'}),'target');
  assert.equal(roleOf({...contact,missionRole:'protect'}),'protect');
});

test('the navigation proxy keeps the role so the mission marker can take its colour', () => {
  const ship={id:'t',name:'Relief transport',missionRole:'protect',x:0,y:0,z:0};
  assert.equal(missionNavigationEntity(ship,'traffic','escort',{}).missionRole,'protect');
});

test('the scan readout shows the distance to the scan edge, then the build-up', () => {
  assert.equal(scanReadout(null),null);
  assert.match(scanReadout(detection()).text,/scan edge 580 m/);
  assert.equal(scanReadout(detection({distance:600,edge:180})).state,'warning');
  const scanning=scanReadout(detection({distance:300,edge:-120,inside:true,progress:.5}));
  assert.equal(scanning.state,'scanning');assert.match(scanning.text,/SCANNING 50%/);assert.equal(scanning.progress,.5);
});

test('the warning tone fires once per entry into 1.5 times the scan range', () => {
  const warn=createScanWarning();
  assert.equal(warn(detection()),false);
  assert.equal(warn(detection({distance:600})),true);
  assert.equal(warn(detection({distance:500})),false);
  assert.equal(warn(detection({distance:900})),false);
  assert.equal(warn(detection({distance:620})),true);
  assert.equal(warn(undefined),false);
});

import {placeCaption} from './flight-cue-offset.mjs';
test('role captions clamp inside the viewport with a margin and avoid panels and each other', () => {
  const view={width:1000,height:700};
  const edge=placeCaption({left:900,top:300,right:1060,bottom:330},[],view);
  assert.equal(edge.box.right,984);assert.equal(edge.x,-76);
  const panel={left:300,top:600,right:700,bottom:700};
  const low=placeCaption({left:400,top:610,right:560,bottom:640},[panel],view);
  assert.ok(low.box.bottom<=panel.top,'moved above the gauge panel');
  const placed=placeCaption({left:400,top:300,right:560,bottom:330},[],view).box;
  const next=placeCaption({left:400,top:305,right:560,bottom:335},[placed],view);
  assert.ok(next.box.top>=placed.bottom||next.box.bottom<=placed.top,'a second caption does not draw over the first');
});
