import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {measureNode} from './mission-measure.mjs';
import {measurePressure} from './mission-pressure.mjs';
import {measuredPilots} from './pilot-observer.mjs';

const definition=missionDefinitions.find(entry=>entry.id==='ch3-severed-dreams');
const run={id:'run',definitionSnapshot:definition,node:'secede'};
const pilot={id:'pilot',hull:100};
const craft=id=>({id,missionRun:run.id,missionGroup:'wing',missionHostile:true,hull:10});

test('real defense reports what reached the pilot and which groups earned defense credit',()=>{
  const row=measureNode(definition,run.node,{details:true,focus:true,loadout:'frazi-retrofit',pilot:{skill:'skilled'},seeds:1});
  assert.equal(row.error,undefined);
  const p=row.flights[0].pressure;
  assert.ok(p.inZoneSeconds>0&&p.inZoneSeconds<=p.end);
  assert.ok(p.qualifyingDamage>0&&p.damageReceived>0);
  assert.equal(p.directed,p.contacts+p.misses+p.pending);
  const groups=Object.values(p.groups);
  assert.equal(p.directed,groups.reduce((n,g)=>n+g.directed,0));
  assert.ok(groups.some(g=>g.qualifyingDamage>0));
  assert.equal(row.pressureMedians.targetedSeconds,p.targetedSeconds);
  assert.equal(measuredPilots,null);
});

test('overlapping attackers, staggered waves, interrupted shots and a ceased shooter',()=>{
  const a=craft('a'),b=craft('b'),c=craft('c'),beam={},expired={},inFlight={};
  const world={traffic:[a,b],shots:[beam,expired],pilots:new Map([[pilot.id,pilot]])};
  const {pressure:p}=measurePressure(pilot,run,observer=>{
    observer.tick(world,1);
    observer.targeted(a);observer.targeted(b);
    observer.launch(world,a,beam);observer.launch(world,b,expired);
    observer.tick(world,1);
    observer.contact(beam);observer.contact(beam);
    observer.damage(a,a.id,5);
    observer.damage(null,'ambient',3);
    world.shots=[];
    observer.tick(world,1);
    world.traffic=[c];
    observer.tick(world,1);
    c.missionCeased=true;
    observer.launch(world,c,null,true);
    observer.launch(world,c,inFlight);
    world.shots.push(inFlight);
    observer.tick(world,1);
    observer.tick({traffic:[],shots:[]},1);// pilot left, shot still flying in its original world
    return {};
  });
  assert.equal(p.targetedSeconds,1);
  assert.equal(p.longestFireGap,3);
  assert.equal(p.damageReceived,5);
  assert.equal(p.otherDamage,3);
  assert.deepEqual([p.directed,p.contacts,p.misses,p.pending],[4,2,1,1]);
  assert.equal(p.ceasefireViolations,2);
  assert.deepEqual(p.groups.wing.waves.map(w=>[w.ships,w.directed,w.contacts,w.misses,w.pending]),[[2,2,1,1,0],[1,2,1,0,1]]);
});

test('a failed flight detaches all probes',()=>{
  assert.throws(()=>measurePressure(pilot,run,observer=>{
    assert.equal(measuredPilots.get(pilot),observer);
    throw Error('broken flight');
  }),/broken flight/);
  assert.equal(measuredPilots,null);
});
