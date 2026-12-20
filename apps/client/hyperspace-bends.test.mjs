// The angled route (contract section 20.13): turns come from the star chart, are capped and smoothed, and leave the sim's timing alone.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {arrange} from './galaxy-map.js';
import {neighbors} from '../../packages/sim/galaxy-sortie.mjs';
import {bendRules,chartBearing,createBendMap,routeTurns} from '../../packages/sim/hyperspace-bends.mjs';

const chart=arrange();
const positionOf=id=>chart.get(id);
const limit=bendRules.maxDeg*Math.PI/180;

test('chart bearing: up is 0, right is a quarter turn clockwise',()=>{
  assert.equal(chartBearing({x:0,y:0},{x:0,y:-10}),0);
  assert.ok(Math.abs(chartBearing({x:0,y:0},{x:10,y:0})-Math.PI/2)<1e-9);
  assert.ok(Math.abs(Math.abs(chartBearing({x:0,y:0},{x:0,y:10}))-Math.PI)<1e-9);
});

test('a right turn on the chart is a positive turn, scaled down and capped, for every three-system run in the real graph',()=>{
  const route=['a','b','c'],pos={a:{x:0,y:10},b:{x:0,y:0},c:{x:10,y:0}};
  const [start,turn,end]=routeTurns(route,id=>pos[id]);
  assert.equal(start,0);assert.equal(end,0);
  assert.ok(Math.abs(turn-Math.PI/2*bendRules.scale)<1e-9 || Math.abs(turn)===limit,'a right-angle chart turn is scaled and capped');
  assert.ok(turn>0);
  let runs=0,widest=0,turning=0;
  for(const [b,list] of Object.entries(neighbors))for(const a of list)for(const c of neighbors[b]){
    if(a===c)continue;
    const [,t]=routeTurns([a,b,c],positionOf);
    runs++;widest=Math.max(widest,Math.abs(t));if(Math.abs(t)>.05)turning++;
    assert.ok(Math.abs(t)<=limit+1e-9,a+'>'+b+'>'+c);
  }
  assert.ok(runs>100 && turning>runs/3,'the chart really bends the routes ('+turning+' of '+runs+')');
  assert.ok(widest>limit*.9,'and some reach the cap');
});

test('the map: continuous, a unit-speed centre line, the orb on it, lateral offsets square to the beam',()=>{
  const nodes=[0,4400,8000,12800],turns=[0,.5,-.6,0],window=1200;
  const map=createBendMap(nodes,turns,window);
  assert.ok(map.active);
  assert.equal(map.heading(0),0);
  assert.ok(Math.abs(map.heading(6200)-.5)<1e-9,'the first turn is complete between the orbs');
  assert.ok(Math.abs(map.heading(20000)+.1)<1e-9,'the turns add');
  let last=map.centre(0);
  for(let z=10;z<=14000;z+=10){
    const c=map.centre(z),run=Math.hypot(c.x-last.x,c.z-last.z);
    assert.ok(Math.abs(run-10)<.05,'arc length at '+z+': '+run);
    assert.ok(Math.abs(map.heading(z)-map.heading(z-10))<.02,'heading is smooth at '+z);
    last=c;
  }
  const orb=map.place(0,0,nodes[1]),centre=map.centre(nodes[1]);
  assert.ok(Math.hypot(orb.x-centre.x,orb.z-centre.z)<1e-9);
  const h=map.heading(6000),a=map.place(0,0,6000),b=map.place(100,0,6000);
  assert.ok(Math.abs((b.x-a.x)*Math.sin(h)+(b.z-a.z)*Math.cos(h))<1e-6,'a lateral offset is square to the beam');
  assert.ok(Math.abs(Math.hypot(b.x-a.x,b.z-a.z)-100)<1e-6);
  assert.equal(map.place(0,25,6000).y,25);
});

test('no turns is the identity, so the straight lane and the ambush frame are untouched',()=>{
  const map=createBendMap([0,4000,8000],[0,0,0],1200);
  assert.equal(map.active,false);
  assert.deepEqual(map.place(12,-3,5000),{x:12,y:-3,z:5000});
});

test('turns are a picture only: they change no lane length or ETA',async()=>{
  const {routeLegs,transitSeconds}=await import('../../packages/sim/hyperspace.mjs');
  const route=['epsilon','new_harbor','wayfarer'];
  const legs=routeLegs(route),before=legs.map(leg=>leg.lengthMilli);
  routeTurns(route,positionOf);
  assert.deepEqual(routeLegs(route).map(leg=>leg.lengthMilli),before);
  assert.ok(transitSeconds(before[0]+before[1],1)>0);
});
