import assert from 'node:assert/strict';
import test from 'node:test';
import {battleOutlook,battleSceneEligible} from './battle-theatres.mjs';
import {battleCueFor} from './clash-aid.mjs';
import {encounterPositionClear} from './encounter-locations.mjs';
import {opposingFactions,stampWorldWar} from './faction-war.mjs';
import {advanceClashes,routeBattleFits} from './fleet-ops.mjs';
import {npcShipCount} from './fleet-roster.mjs';
import {addPilot,createWorld,setInput} from './flight.mjs';
import {advanceFrontierEncounters} from './frontier-encounters.mjs';
import {gatePoint,gateYaw} from './gate-frame.mjs';
import {flyUntilClear,placeAtSlot} from './gate-test-support.mjs';
import {createRegion,locate,plotCourse,tickRegion} from './regional.mjs';
import {routeScene} from './route-clashes.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {shipBudgetFor} from './traffic-profile.mjs';
import {worldRegions} from './world-region.mjs';
import {runHeading} from './gate-run.mjs';

function scenario(systemId,year,flags={},resolved=[]){
  const world=createWorld(systemId);
  const region=new Map([[systemId,world]]);
  region.missionGraph={year,flags,resolved};
  worldRegions.set(world,region);
  world.shadowWar=year===2260||year===2261;
  stampWorldWar(world,year,flags,world.shadowWar);
  return world;
}
const advance=(world,seconds)=>advanceClashes(world,seconds,{});
const clashShips=world=>world.fleetWaves.filter(wave=>wave.clashId!==undefined).flatMap(wave=>wave.members);

test('theatres cover the five route bands in order and stay away from closed space',()=>{
  const worlds=[
    scenario('kar_desh_belt',2259),scenario('gthar_approach',2259),scenario('gorash',2259),
    scenario('arcturus',2258),scenario('sol',2258),
  ];
  const outlooks=worlds.map(battleOutlook);
  assert.deepEqual(outlooks.map(row=>row.tier),['front','border','frontier','trade','core']);
  assert.ok(outlooks.every((row,i)=>i===0||row.chance<outlooks[i-1].chance));
  const initialTimes=worlds.map(world=>{advance(world,0);return world.clash.timer;});
  assert.ok(initialTimes[0]<initialTimes[3]&&initialTimes[1]<initialTimes[4]);
  for(const key of ['dockingClosed','tradeRestricted']){
    const world=scenario('zhabar',2262);
    world[key]=true;
    assert.equal(battleOutlook(world),undefined);
  }
});

test('Epsilon has visit-only security scenes throughout the campaign and no scheduled war',()=>{
  for(const year of [2258,2259,2260,2261,2262]){
    const world=scenario('epsilon',year);
    assert.equal(battleOutlook(world).chance,.15);
    assert.ok(battleSceneEligible(world,'epsilon-runner-intercept'));
    assert.ok(battleSceneEligible(world,'epsilon-freight-rescue'));
    assert.equal(battleSceneEligible(world,'epsilon-beam-intercept'),false);
    assert.equal(battleSceneEligible(world,'ranger-beam-intercept'),false);
    assert.equal(world.warLevel,0);
    assert.equal(opposingFactions(world,'earth','centauri'),false);
    advance(world,1800);
    assert.equal(world.clash.phase,'idle');
  }
  for(const world of [scenario('epsilon',2261,{'canon.ancientsDeparted':true}),scenario('epsilon',2262,{},['ch4-into-the-fire'])]){
    assert.ok(battleSceneEligible(world,'epsilon-beam-intercept'));
    assert.equal(battleSceneEligible(world,'ancient-crossfire'),false);
  }
});

test('milestones change the eligible parties along the travelled routes',()=>{
  const has=(world,row)=>assert.ok(battleSceneEligible(world,row),world.systemId+' '+row);
  const surrendered={'canon.narnSurrender':true};
  has(scenario('zhabar',2259,surrendered),'drazi-shipping');
  has(scenario('copper_exchange',2259,surrendered),'pakmara-shipping');
  assert.equal(battleSceneEligible(scenario('ragesh',2259,surrendered),'convoy-interception'),false);
  assert.equal(opposingFactions(scenario('gorash',2259,{'canon.narnFreed':true}),'centauri','narn'),false);
  has(scenario('brakir',2260,surrendered),'brakiri-strike');
  has(scenario('zagros',2260,surrendered),'zagros-blockade');
  assert.equal(battleSceneEligible(scenario('zagros',2260,{'canon.zagrosBlockadeLifted':true}),'zagros-blockade'),false);
  const departed={'canon.ancientsDeparted':true};
  for(const id of ['zagros','zhabar','thorn_pass','split_crest','kar_desh_belt','selari_crossing','gthar_approach']){
    const world=scenario(id,2261,departed);
    has(world,'ranger-counterpiracy');
    has(world,'drazi-counterpiracy');
    assert.equal(battleSceneEligible(world,'ancient-crossfire'),false);
    assert.equal(opposingFactions(world,'shadow','rangers'),false);
  }
  for(const id of ['zagros','kar_desh_belt','brakir']){
    assert.equal(battleSceneEligible(scenario(id,2261),'ranger-beam-intercept'),false);
    for(const flags of [departed,{...departed,'canon.earthLiberated':true}]){
      const world=scenario(id,2261,flags);
      has(world,'ranger-beam-intercept');
      has(world,'relief-freighter-ambush');
      assert.equal(opposingFactions(world,'unidentified','rangers'),false);
      assert.equal(opposingFactions(world,'unidentified','drazi'),false);
    }
    has(scenario(id,2261,{},['ch4-into-the-fire']),'ranger-beam-intercept');
    assert.equal(battleSceneEligible(scenario(id,2262,departed),'ranger-beam-intercept'),false);
    assert.equal(battleSceneEligible(scenario(id,2262,{'canon.centauriWithdrawn':true}),'relief-freighter-ambush'),false);
  }
  has(scenario('valens_passage',2261,departed),'caste-evacuation');
  assert.equal(battleSceneEligible(scenario('valens_passage',2261,departed,['side-proxima']),'caste-evacuation'),false);
  for(const id of ['valens_passage','luminous_reach']){
    const world=scenario(id,2261,departed);
    has(world,'minbari-transport-defense');
    assert.equal(opposingFactions(world,'outlaw','minbari'),false);
  }
  has(scenario('proxima',2261,departed),'defector-flight');
  assert.equal(battleOutlook(scenario('proxima',2261,{...departed,'canon.earthLiberated':true})),undefined);
  has(scenario('zhabar',2262),'shipping-attack');
  const crisis=scenario('zhabar',2262,{},['ch5-movements']);
  has(crisis,'alliance-crisis');
  has(crisis,'narn-alliance-line');
  assert.equal(opposingFactions(crisis,'narn','centauri'),false);
  const withdrawn=scenario('zhabar',2262,{'canon.centauriWithdrawn':true},['ch5-movements']);
  has(withdrawn,'ranger-counterpiracy');
  assert.equal(battleSceneEligible(withdrawn,'alliance-crisis'),false);
  assert.equal(battleSceneEligible(withdrawn,'shipping-attack'),false);
});

test('recurring strategic battles rotate with both regional engagements without simulating an empty system',()=>{
  const world=scenario('selari_crossing',2259);
  advance(world,0);
  for(const row of ['centauri-narn-war','convoy-interception','narn-counterattack','centauri-narn-war']){
    world.clash.timer=0;
    advance(world,0);
    assert.equal(world.clash.phase,'abstract');
    assert.equal(world.clash.row,row);
    assert.equal(clashShips(world).length,0);
    advance(world,world.clash.duration+1);
    assert.equal(world.clash.phase,'idle');
    assert.equal(world.clash.log.at(-1).row,row);
    assert.equal(world.clash.log.at(-1).abstract,true);
  }
});

test('the chart capacity check keeps room for the convoy transport and its escort',()=>{
  const world=scenario('new_harbor',2258);
  const budget=shipBudgetFor(world.systemId,world.warLevel);
  while(npcShipCount(world)<budget-2)world.traffic.push({id:'occupied-'+world.traffic.length});
  assert.equal(routeBattleFits(world,routeScene('commerce-patrol')),true);
  assert.equal(routeBattleFits(world,routeScene('commerce-raid')),false);
  world.traffic.pop();
  assert.equal(routeBattleFits(world,routeScene('commerce-raid')),true);
});

test('a live gate jump can pick up the same abstract escort battle and see real crossfire without joining in',()=>{
  const region=seedSimRandom(createRegion(),7),source=region.get('kar_desh_belt'),target=region.get('zagros');
  region.missionGraph={year:2261,flags:{'canon.ancientsDeparted':true},resolved:['ch4-into-the-fire']};
  addPilot(source,'w','Witness');
  const pilot=source.pilots.get('w');
  tickRegion(region,1/30);
  target.clash.row='relief-freighter-ambush';
  target.clash.timer=0;
  tickRegion(region,1/30);
  assert.equal(target.clash.phase,'abstract');
  assert.equal(target.clash.row,'ranger-counterpiracy');
  assert.equal(clashShips(target).length,0);
  const {count}=target.clash;
  target.clash=JSON.parse(JSON.stringify(target.clash));
  placeAtSlot(source,pilot);
  assert.ok(plotCourse(source,pilot.id,{destination:target.systemId}));
  assert.ok(flyUntilClear(region,pilot));
  assert.equal(locate(region,pilot.id),target);
  assert.ok(routeBattleFits(target,routeScene(target.clash.row),target.clash.level));
  tickRegion(region,1/30);
  for(let i=0;i<1800&&target.clash.phase==='abstract';i++){
    const cue=battleCueFor(target,pilot);
    assert.ok(cue,'the air traffic report retains its flight bearing');
    const heading=runHeading(pilot,cue),yaw=heading.yaw-pilot.yaw;
    setInput(target,pilot.id,{seq:i+10000,turn:Math.atan2(Math.sin(yaw),Math.cos(yaw))*5,
      look:(heading.pitch-pilot.pitch)*5,thrust:.7});
    tickRegion(region,.1);
  }
  assert.equal(target.clash.phase,'live',JSON.stringify({clash:target.clash,npc:npcShipCount(target),budget:shipBudgetFor(target.systemId,target.warLevel),tick:target.tick}));
  assert.equal(target.clash.row,'ranger-counterpiracy');
  assert.equal(target.clash.count,count);
  assert.equal(target.clash.elapsed,0);
  const ships=clashShips(target),sides=new Map(ships.map(ship=>[ship.id,ship.fleetFaction]));
  assert.ok(ships.some(ship=>ship.kind==='freighter'));
  assert.ok(npcShipCount(target)<=shipBudgetFor(target.systemId,target.warLevel));
  for(const ship of ships)assert.ok(encounterPositionClear(target,ship,120));
  let hit;
  for(let i=0;i<500&&!hit;i++){
    tickRegion(region,.1);
    hit=target.impacts.find(impact=>sides.has(impact.ownerId)&&sides.has(impact.targetId)&&sides.get(impact.ownerId)!==sides.get(impact.targetId));
  }
  assert.ok(hit,'a visible participant was struck by the opposing side');
  assert.ok(ships.every(ship=>ship.aggressor!==pilot.id));
  assert.equal(pilot.account.encounterHistory,undefined);
});

test('fresh postwar reports are seeded, then advance from the reloaded encounter row',()=>{
  const rows=new Set();
  const departed={'canon.ancientsDeparted':true,'canon.earthLiberated':true};
  function stage(seed){
    const world=seedSimRandom(scenario('zagros',2261,departed),seed);
    advance(world,0);
    world.clash.timer=0;
    advance(world,0);
    assert.equal(world.clash.phase,'abstract');
    return world;
  }
  for(let seed=1;seed<=24;seed++)rows.add(stage(seed).clash.row);
  assert.deepEqual(rows,new Set(['relief-freighter-ambush','ranger-beam-intercept','ranger-counterpiracy','drazi-counterpiracy']));
  const first=stage(7),restored=scenario('zagros',2261,departed);
  assert.equal(stage(7).clash.row,first.clash.row);
  restored.clash=JSON.parse(JSON.stringify(first.clash));
  for(const world of [first,restored]){
    advance(world,world.clash.duration+1);
    world.clash.timer=0;
    advance(world,0);
  }
  assert.equal(restored.clash.row,first.clash.row);
  assert.equal(restored.clash.count,first.clash.count);
});

test('an off-screen engagement retains its slot when the pilot could roll a new incident',()=>{
  const world=seedSimRandom(scenario('gthar_approach',2259),1);
  // Hold a themed rather than a strategic row from the recurring rotation.
  advance(world,0);
  world.clash.row='centauri-narn-war';
  world.clash.timer=0;
  advance(world,0);
  assert.equal(world.clash.row,'evacuation-flight');
  addPilot(world,'w','Witness');
  const pilot=world.pilots.get('w');
  Object.assign(pilot,gatePoint(world.gate,0,150,-1800),{yaw:gateYaw(world.gate,Math.PI),docked:false});
  advanceFrontierEncounters(world,1/30,()=>{},()=>assert.fail('the passage must not roll a new encounter'));
  assert.equal(world.frontierEncounter,undefined);
  advance(world,1/30);
  assert.equal(world.clash.phase,'live');
  assert.equal(world.clash.row,'evacuation-flight');
  assert.ok(clashShips(world).length>0);
});
