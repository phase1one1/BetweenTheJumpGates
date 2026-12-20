import test from 'node:test';
import assert from 'node:assert/strict';
import {fallOrbit} from '../../content/missions/chapter5.mjs';
import {fallDefinition,rig5} from './chapter5-fixture.mjs';
import {applyMissionEffect,findMissionEntities,moveMissionEntities} from './mission-scenarios.mjs';
import {trafficSnapshot} from './flight-traffic.mjs';
import {wingTarget} from './mission-engagement.mjs';
import {isFighterClass} from './npc-strafe.mjs';

test('5.4 enlisted support fights independently, honours marks and drops ceased ships',()=>{
  const {region,run,world,p,driver}=rig5(57,fallDefinition(),{systemId:'centauri_prime',at:fallOrbit.points.marker});
  driver.step([[p,{}]]);
  const group=name=>findMissionEntities(region,run,name);
  const wing=group('drazi'),enemies=run.definitionSnapshot.nodes.line.battle.enemies.flatMap(group);
  assert.equal(wing.length,2);
  const step=()=>moveMissionEntities(region,run,1/30);
  p.x+=20000;
  step();
  const [ward]=group('flagship');
  assert.ok(ward.missionHold&&group('drones').some(ship=>ship.npcTarget===ward.id),'a held ward remains under attack');
  for(const ship of wing){
    assert.equal(ship.kind,'escort');
    assert.ok(enemies.some(foe=>foe.id===ship.npcTarget&&!foe.shrouded&&!isFighterClass(foe)));
    assert.ok(ship.speed>0);
  }
  const fighter=group('drones')[0];
  fighter.designatedSeconds=6;step();
  assert.ok(wing.every(ship=>ship.npcTarget===fighter.id));
  fighter.designatedSeconds=0;
  const mark=group('crewless')[0];
  mark.designatedSeconds=6;step();
  assert.ok(wing.every(ship=>ship.npcTarget===mark.id));
  applyMissionEffect(region,{},run,{type:'ceaseFire',groups:['crewless']},'disengage');
  step();
  assert.ok(wing.every(ship=>ship.npcTarget&&!group('crewless').some(foe=>foe.id===ship.npcTarget)));
  const snapshot=trafficSnapshot(world);
  assert.equal(snapshot.find(row=>row.id===mark.id).stoodDown,true);
  assert.equal(snapshot.find(row=>row.id===group('raiders')[0].id).stoodDown,undefined);
});

test('a wing covers multiple nearby threats, retains passes and converges on a mark',()=>{
  const a={id:'a',x:10,y:0,z:0},b={...a,id:'b',x:20},ship={x:0,y:0,z:0};
  const assignments=new Map(),choose=()=>wingTarget(ship,[a,b],assignments);
  assert.equal(choose(),a);
  assert.equal(choose(),b);
  ship.npcTarget=b.id;
  assert.equal(choose(),b);
  ship.missionDefendGroup=a.missionAttackGroup='ward';
  assert.equal(choose(),a);
  b.designatedSeconds=1;
  assert.equal(choose(),b);
});
