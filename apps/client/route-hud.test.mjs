import assert from 'node:assert/strict';
import test from 'node:test';
import {canCancelCourse,gateLabelText,gateLaneActive,routeStatusText,routeStripText} from './route-hud.mjs';

const course={destination:'narn',destinationName:'Narn',next:{id:'wayfarer',name:'Wayfarer Anchor'},jumpsRemaining:4};

test('the route strip names the next gate and the jumps left to the destination',()=>{
  assert.equal(routeStripText(course),'Next: Wayfarer Anchor · 4 jumps to Narn');
  assert.equal(routeStripText({...course,jumpsRemaining:1}),'Next: Wayfarer Anchor · 1 jump to Narn');
  assert.equal(routeStripText({...course,next:null}),'Course: Narn');
  assert.equal(routeStripText(null),'');
  assert.equal(routeStripText({next:{name:'x'}}),'');
});

test('the status line says what the autopilot is doing and that steering takes the helm',()=>{
  assert.equal(routeStatusText(course,{gateStage:{staged:false,armed:true}},false),'Flying to the gate to jump · steer to take the helm');
  assert.equal(routeStatusText(course,{gateStage:{staged:true,armed:true}},false),'Staged · jumping');
  for(const text of [routeStatusText(course,{gateStage:{staged:false}},false),routeStatusText(course,{gateStage:{staged:true}},false),routeStatusText(course,{},false)])
    assert.doesNotMatch(text,/confirm|press X/i,'no confirmation step remains');
  assert.equal(routeStatusText(course,{flightAssist:false,gateStage:{staged:false}},false),
    'Flying to the gate to jump · steer to take the helm · Autopilot: flight assist engaged');
  assert.equal(routeStatusText(course,{flightAssist:false,gateStage:{staged:true}},false),'Staged · jumping · Autopilot: flight assist engaged');
  assert.equal(routeStatusText(course,{flightAssist:true,gateStage:{staged:true}},false),'Staged · jumping','no note when assist is already on');
  assert.equal(routeStatusText(course,{},false),'Course set');
  assert.equal(routeStatusText({...course,auto:false},{},false),'Course paused · Shift+X to jump');
  assert.equal(routeStatusText(course,{docked:true},false),'Course set · launch to begin');
  assert.equal(routeStatusText(null,{},false),'');
  assert.equal(routeStatusText(course,{gateStage:{}},true),'');
});

test('the gate label shows where this gate leads: staging first, then the course, then the chosen route',()=>{
  assert.equal(gateLabelText({stage:{destinationName:'Meridian Spur'},course,selectedName:'Epsilon'}),'To Meridian Spur');
  assert.equal(gateLabelText({course,selectedName:'Epsilon'}),'To Wayfarer Anchor · on to Narn');
  assert.equal(gateLabelText({course:{...course,next:{name:'Narn'}},selectedName:'x'}),'To Narn');
  assert.equal(gateLabelText({selectedName:'Epsilon'}),'To Epsilon');
  assert.equal(gateLabelText({}),'');
});

test('the approach lane lights only for a pilot whose route or staging uses the gate',()=>{
  assert.equal(gateLaneActive({course}),true);
  assert.equal(gateLaneActive({stage:{}}),true);
  assert.equal(gateLaneActive({course:{...course,next:null}}),false);
  assert.equal(gateLaneActive({}),false);
  assert.equal(canCancelCourse(course,{}),true);
  assert.equal(canCancelCourse(null,{gateStage:{}}),true);
  assert.equal(canCancelCourse(null,{}),false);
});
