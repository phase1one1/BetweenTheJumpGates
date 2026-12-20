import test from 'node:test';
import assert from 'node:assert/strict';
import {at,definition,healthOf,lineNode,rig,ships,spawn} from './fleet-battle-fixture.mjs';
import {applyMissionEffect} from './mission-effects.mjs';
import {moveMissionEntities} from './mission-scenarios.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';

test('fleet orders reject duplicate, self and missing targets and invalid blast sites',()=>{
  const validate=effect=>validateMissionDefinitions([definition(lineNode({events:[
    {id:'pass',after:1,trigger:{kind:'elapsed'},effects:[effect]}
  ]}))]);
  const order={type:'retarget',group:'fleet',attackGroup:'hybrids',otherTargets:['wing']};
  assert.ok(validate(order));
  for(const otherTargets of [['wing','wing'],['fleet'],['hybrids'],['absent']])
    assert.throws(()=>validate({...order,otherTargets}),/retarget/);
  const blast={type:'asteroidBlast',group:'hybrids',rocks:[[0,0,1000]],radius:800,damage:2000};
  assert.ok(validate(blast));
  for(const rocks of [[],[[0,NaN,0]],[[0,0,50001]]])
    assert.throws(()=>validate({...blast,rocks}),/invalid asteroid blast/);
});

function battle(){
  const staged={hostile:true,hold:true,hostileOnRelease:true};
  const enter=[
    spawn('fleet',at(-1100,0,300),[{hullId:'white-star'}],{hold:true}),
    spawn('hybrids',at(0,0,1000),[{hullId:'shadow-vessel',count:2}],staged),
    spawn('wing',at(0,0,2250),[{hullId:'vorlon-transport'}],staged),
    spawn('screen',at(400,0,2250),[{hullId:'vorlon-fighter'}],staged)
  ];
  const {region,run,state,sol,p,driver}=rig(75,definition(lineNode({enter})));
  const group=name=>ships(region,run,name);
  let serial=0;
  const order=effect=>applyMissionEffect(region,state,run,effect,'orders-'+serial++);
  const attack=(group,attackGroup,...otherTargets)=>order({type:'retarget',group,attackGroup,otherTargets});
  const step=(ticks=1)=>{for(let n=0;n<ticks;n++)driver.step([[p,{}]]);};
  attack('hybrids','wing','screen');
  attack('wing','hybrids');
  attack('screen','hybrids');
  return {order,attack,step,sol,group,region,run,p};
}

test('a fleet order survives a pause without the pilot and a reload of group records',()=>{
  const {region,run,sol,p,step,group}=battle(),[ship]=group('hybrids');
  step();
  assert.ok(ship.npcTarget);
  sol.pilots.delete(p.id);
  moveMissionEntities(region,run,1/30);
  assert.equal(ship.npcTarget,null);
  run.groups=JSON.parse(JSON.stringify(run.groups));
  sol.pilots.set(p.id,p);
  group('wing')[0].disabled=true;
  moveMissionEntities(region,run,1/30);
  assert.equal(ship.npcTarget,group('screen')[0].id);
  assert.equal(ship.missionHostile,false);
});

test('neutral wings fight only the assigned groups and reacquire across the roster',()=>{
  const {group,step}=battle(),shadows=group('hybrids'),[transport]=group('wing'),[fighter]=group('screen');
  const formations=[...shadows,transport,fighter],before=formations.map(healthOf);
  step();
  for(const ship of formations){
    assert.equal(ship.missionHostile,false);
    assert.equal(ship.aggressor,null);
  }
  assert.deepEqual(new Set(shadows.map(s=>s.npcTarget)),new Set([transport.id,fighter.id]));
  for(const ship of [transport,fighter])assert.ok(shadows.some(s=>s.id===ship.npcTarget));
  step(240);
  assert.ok(formations.some((ship,i)=>healthOf(ship)<before[i]),'ordinary weapons dealt damage');
  transport.disabled=true;step();
  for(const ship of shadows)assert.equal(ship.npcTarget,fighter.id);
  fighter.disabled=true;step();
  for(const ship of shadows){
    assert.equal(ship.npcTarget,null);
    assert.equal(ship.aggressor,null);
  }
});

test('release changes allegiance, a new order interrupts maneuvers and cease-fire cuts active beams',()=>{
  const {group,order,step,attack,sol}=battle(),[flagship]=group('fleet'),shadows=group('hybrids');
  order({type:'maneuver',group:'fleet',destination:at(-1100,0,1800),speed:120});
  step(30);
  assert.ok(flagship.missionPost&&flagship.missionCeased);
  order({type:'release',groups:['hybrids','wing','screen']});
  attack('hybrids','fleet');
  attack('fleet','hybrids','screen');
  step();
  assert.ok(!flagship.missionPost&&!flagship.missionCeased&&flagship.npcTarget);
  for(const ship of shadows){
    assert.ok(ship.missionHostile);
    assert.equal(ship.npcTarget,flagship.id);
  }
  const ownerId=shadows[0].id;
  sol.shots.push({ownerId,sustained:true},{ownerId:'elsewhere',sustained:true});
  order({type:'ceaseFire',groups:['fleet','hybrids','wing','screen']});
  assert.ok(!sol.shots.some(s=>s.ownerId===ownerId&&s.sustained));
  assert.ok(sol.shots.some(s=>s.ownerId==='elsewhere'));
  sol.shots=sol.shots.filter(s=>s.ownerId!=='elsewhere');
  step();
  for(const ship of [...shadows,flagship,...group('wing'),...group('screen')]){
    assert.ok(ship.missionHoldFire);
    assert.equal(ship.npcTarget,null);
    assert.equal(ship.aggressor,null);
  }
});
