import assert from 'node:assert/strict';
import {test} from 'node:test';
import {roleColors,roleOf,scanReadout,createScanWarning,wardStateText,wardStateTag} from './mission-roles.mjs';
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

test('a beaten ship loses its marker unless an objective still wants something from it',()=>{
  const beaten={missionRole:'target',disabled:true};
  for(const missionAction of [undefined,'Put down'])assert.equal(roleOf({...beaten,missionAction}),undefined);
  for(const missionAction of ['Destroy','Disable','Board','Scan'])assert.equal(roleOf({...beaten,missionAction}),'target');
  assert.equal(roleOf({missionRole:'protect',disabled:true}),'protect');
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

test('a run with cover says hidden or seen, and what is missing', () => {
  const cover=(over={})=>({entityId:'b',name:'Centauri battleship',covered:false,distance:300,within:120,below:true,keel:-40,half:[60,200],speed:45,mine:45,...over});
  const read=(over,rest={})=>scanReadout(detection({cover:cover(over),...rest}));
  assert.equal(read({covered:true}).state,'hidden');assert.match(read({covered:true}).text,/^HIDDEN.*battleship/);
  assert.match(read({covered:true,sweep:{by:['c'],left:4}}).text,/^HIDDEN · SEARCH LIGHTS 4 s · stay beneath the Centauri battleship at 45 m\/s/);
  assert.match(read({reason:'far',sweep:{by:['c'],left:4}}).text,/^IN THE OPEN.*within 120 m/);
  assert.match(read({reason:'far'}).text,/^IN THE OPEN/);
  const seen=read({reason:'above'},{inside:true,progress:.4});assert.equal(seen.state,'scanning');assert.match(seen.text,/^SEEN · scan 40%/);
  assert.equal(new Set(['far','above','drift'].map(reason=>read({reason,maxDrift:20,mine:90}).text)).size,3,'each missing thing has its own words');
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

test('a disabled ward says so, not how fast it is sailing',()=>{
  assert.match(wardStateText({wardState:'disabled'}),/Disabled/);assert.match(wardStateTag({wardState:'disabled'}),/Disabled/);
});
test('a ship the team has been aboard no longer says Board',()=>{
  const ship={missionRole:'target',missionAction:'Board',disabled:true};
  assert.equal(roleOf({...ship,boardingState:'disabled'}),'target');assert.equal(roleOf({...ship,boardingState:'plundered'}),undefined);
});

test('while the autopilot holds the ship for a jump, the scan readout says to wait for it', () => {
  for(const over of [{pursuing:true},{distance:300,edge:-120,inside:true,progress:.5}]){
    assert.match(scanReadout(detection(over),{atGate:true}).text,/hold for the jump$/);
    assert.doesNotMatch(scanReadout(detection(over)).text,/hold for the jump/);
  }
});

test('under cover the readout counts the metres to the edge of her shadow; speed is an order only where drifting is seen', () => {
  const read=over=>scanReadout(detection({cover:{entityId:'b',name:'Centauri battleship',covered:true,distance:60,within:120,below:true,speed:59,mine:16,edge:38,...over}})).text;
  assert.equal(read(),'HIDDEN · 38 m to the edge of her shadow · the Centauri battleship flies at 59 m/s');
  assert.equal(read({maxDrift:20}),'HIDDEN · 38 m to the edge of her shadow · keep to 59 m/s (you: 16)');
  assert.match(read({below:false}),/38 m to the edge of cover/);
  assert.match(read({sweep:{by:['c'],left:4}}),/^HIDDEN · SEARCH LIGHTS 4 s · 38 m to the edge/);
});
