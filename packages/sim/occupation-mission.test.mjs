import assert from 'node:assert/strict';
import {test} from 'node:test';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {addPilot} from './flight.mjs';
import {createRegion,tickRegion} from './regional.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {missionNavigationObjective} from './mission-navigation.mjs';
import {encounterPositionClear,liveMissionTraffic,pendingAuthoredFleetEncounter} from './encounter-locations.mjs';
import {followupBlocked} from './encounter-followup.mjs';
import {advanceFrontierEncounters} from './frontier-encounters.mjs';
import {shipBudgetFor,npcShipCount} from './faction-fleet.mjs';
import {missionHailsFor} from './mission-hails.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {nuclearLaunchesFor} from './nuclear-launch-events.mjs';
import {PURSUIT_SECONDS,PURSUIT_STOP_FACTOR,SCAN_SECONDS} from './mission-detection.mjs';

function approach(choice='declare',wing=false,beforeChoice){
  const region=createRegion(),epsilon=region.get('epsilon');attachMissionRewardAdapter(region);
  region.missionOnline=new Set();
  for(let i=0;i<(wing?2:1);i++){
    const id='raid-pilot-'+i;addPilot(epsilon,id,id);const p=epsilon.pilots.get(id);
    p.legalId='seat:'+id;Object.assign(p,{docked:true,portId:'station'});region.missionOnline.add(p.legalId);
  }
  const pilot=epsilon.pilots.get('raid-pilot-0'),state=initializeMissionSystem(region,missionDefinitions);
  state.year=2259;state.resolved=missionDefinitions.filter(row=>row.id!=='ch2-twilight').map(row=>row.id);
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:'ch2-twilight',offerRevision:state.worldRevision},missionDefinitions),state.notice);
  const run=state.runs.at(-1);
  if(wing)assert.ok(missionOrder(region,epsilon.pilots.get('raid-pilot-1'),{action:'helpAndTrack',runId:run.id,runRevision:run.revision},missionDefinitions));
  assert.ok(missionOrder(region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'load'},missionDefinitions));
  const arrival=run.definitionSnapshot.nodes.narnApproach.objective.position,narn=region.get('narn');
  for(const current of region.values())current.pilots.delete(pilot.id);
  narn.pilots.set(pilot.id,pilot);Object.assign(pilot,{x:arrival[0],y:arrival[1],z:arrival[2],docked:false,portId:undefined});
  let wingmate;
  if(wing){wingmate=epsilon.pilots.get('raid-pilot-1');epsilon.pilots.delete(wingmate.id);narn.pilots.set(wingmate.id,wingmate);Object.assign(wingmate,{x:arrival[0]+100,y:arrival[1],z:arrival[2],docked:false,portId:undefined});}
  advanceMissionSystem(region,.05,missionDefinitions);tickRegion(region,.05);
  beforeChoice?.(pilot,run,region);
  assert.ok(missionOrder(region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:choice},missionDefinitions),state.notice);
  const group=choice==='declare'?'duty-post':'customs',ship=narn.traffic.find(s=>s.missionGroup===group);
  assert.ok(ship);
  return {region,narn,pilot,wingmate,run,arrival,ship};
}

// The raid on its own: since 2.3 v50 Na’Kal’s cruiser arrives with it, and in a full system that mission fight takes the place of a raid still waiting for room.
const raidOnly=(_pilot,run)=>{const node=run.definitionSnapshot.nodes.declared;node.events=node.events.filter(event=>event.id==='resistance-raid');};

function stageBeyondPursuitRange(pilot,run){
  const node=run.definitionSnapshot.nodes.run;
  const [x,y,z]=node.enter.find(effect=>effect.group==='customs').position;
  Object.assign(pilot,{x:x+node.objective.detectionRadius*PURSUIT_STOP_FACTOR+600,y,z});
}

test('running the blockade starts pursuit on the first tick from beyond the usual leash, with a separate scan dwell',()=>{
  const {region,pilot,run,ship}=approach('run',false,stageBeyondPursuitRange);
  const range=run.definitionSnapshot.nodes.run.objective.detectionRadius;
  const gap=()=>Math.hypot(ship.x-pilot.x,ship.y-pilot.y,ship.z-pilot.z);
  const tick=()=>advanceMissionSystem(region,.05,missionDefinitions);
  const startGap=gap();
  assert.ok(startGap>range*PURSUIT_STOP_FACTOR);
  tick();
  assert.equal(ship.missionPursuit?.active,true);
  assert.equal(missionSystemView(region,pilot,missionDefinitions).active.detection.pursuing,true);
  assert.equal(missionHailsFor(region,pilot).filter(h=>/heave to/.test(h.text)).length,1);
  assert.ok(!run.scanProgress,'the ship cannot scan until it reaches the carrier');

  ship.missionPursuit.seconds=PURSUIT_SECONDS;
  for(let i=0;i<100;i++)tick();
  assert.equal(ship.missionPursuit.active,true,'distance and normal pursuit timeout do not end the chase');
  assert.ok(gap()<startGap&&gap()>range,'the ship closes in while still outside scan range');
  assert.ok(!run.scanProgress);
  for(let i=0;i<1200&&!run.scanProgress;i++)tick();
  assert.ok(gap()<=range&&run.scanProgress>0&&run.scanProgress<SCAN_SECONDS);
  assert.equal(run.node,'run','entering the scan ring does not immediately confiscate the cargo');
  for(let i=0;i<100&&run.node==='run';i++)tick();
  assert.equal(run.node,'seized');
  assert.equal(pilot.account.missionCargo.detected,true);
});

test('declared cargo and a pre-activation pursuit snapshot keep their previous behavior',()=>{
  const declared=approach();
  Object.assign(declared.pilot,{x:declared.ship.x+180,y:declared.ship.y,z:declared.ship.z});
  advanceMissionSystem(declared.region,SCAN_SECONDS+.1,missionDefinitions);
  assert.equal(declared.run.node,'declared');
  assert.equal(declared.pilot.account.missionCargo.registered,true);
  assert.ok(!declared.ship.missionPursuit?.active);

  const legacy=approach('run',false,(pilot,run)=>{
    stageBeyondPursuitRange(pilot,run);
    const snapshot=run.definitionSnapshot;
    delete snapshot.nodes.run.objective.pursueOnActivation;
    snapshot.nodes.run.objective.pursuitStartFactor=2;
    run.definitionVersion=--snapshot.version;
  });
  advanceMissionSystem(legacy.region,2,missionDefinitions);
  assert.ok(!legacy.ship.missionPursuit?.active);
  assert.equal(legacy.run.node,'run');
});

test('pursuit on activation requires a detector and excludes the proximity start factor',()=>{
  const definitions=structuredClone(missionDefinitions),objective=definitions.find(d=>d.id==='ch2-twilight').nodes.run.objective;
  objective.pursuitStartFactor=2;
  assert.throws(()=>validateMissionDefinitions(definitions),/pursuit on activation/);
  delete objective.pursuitStartFactor;
  objective.pursueOnActivation='yes';
  assert.throws(()=>validateMissionDefinitions(definitions),/pursuit on activation/);
});

test('fleet requests validate the declared occupation row and event shape',()=>{
  const definitions=structuredClone(missionDefinitions),node=definitions.find(d=>d.id==='ch2-twilight').nodes.declared;
  node.events[0].fleetEncounter.row='centauri-narn-war';
  assert.throws(()=>validateMissionDefinitions(definitions),/occupation encounter row/);
  node.events[0].fleetEncounter.row='centauri-narn-occupation';node.events[0].fleetEncounter.unbounded=true;
  assert.throws(()=>validateMissionDefinitions(definitions),/fleet encounter/);
  delete node.events[0].fleetEncounter.unbounded;
  const optional=definitions.find(d=>d.id==='ch2-twilight').nodes.run.optional;
  optional.objective={type:'wait',duration:5};
  assert.throws(()=>validateMissionDefinitions(definitions),/optional navigation needs a travel or scan position/);
});

test('an occupied authored raid placement is declined without moving traffic or announcing a fight',()=>{
  const {region,narn,run}=approach();
  const blocker={id:'traffic-blocker',x:2600,y:200,z:2900,hull:100,destroyed:false};
  narn.ambientTraffic.push(blocker);
  advanceMissionSystem(region,3.1,missionDefinitions);
  assert.notEqual(narn.clash.phase,'live');
  assert.ok(narn.ambientTraffic.includes(blocker));
  assert.ok(!(run.hailEvents??[]).some(h=>h.speaker==='Ha’Rin, by relay'));
});

test('charted flank guides both pilots then returns navigation to the actual berth',()=>{
  const {region,pilot,wingmate,run}=approach('run',true);
  const view=p=>missionSystemView(region,p,missionDefinitions,{run,raw:true}).active;
  const flank=run.definitionSnapshot.nodes.run.optional.objective.position;// authored against the gate, so read it from the content
  for(const p of [pilot,wingmate]){
    const projected=view(p);
    assert.deepEqual(projected.position,flank);
    assert.equal(projected.navigationLabel,'Go wide of the customs ship');
    assert.equal(missionNavigationObjective(projected).step,'Go wide of the customs ship');
    assert.ok(!projected.objectives.some(row=>row.id.includes(':optional:')),'a waypoint, not a goal on the checklist');
    assert.equal(projected.siteId,undefined);
  }
  Object.assign(pilot,{x:flank[0],y:flank[1],z:flank[2]});advanceMissionSystem(region,.05,missionDefinitions);
  assert.equal(run.optionalProgress.status,'complete');
  for(const p of [pilot,wingmate])assert.equal(missionNavigationObjective(view(p)).siteId,'narn-port');
});

test('real 2.3 approaches request one shared raid and preserve the receipt on reload',()=>{
  for(const choice of ['declare','run']){
    const c=approach(choice,true),{region,narn,run}=c;
    advanceMissionSystem(region,3.1,missionDefinitions);
    assert.equal(narn.clash.phase,'live',JSON.stringify({choice,receipt:run.receipts,traffic:narn.traffic.filter(s=>s.missionEntity).map(s=>[s.missionShipRole,s.missionRetiring]),budget:shipBudgetFor('narn',narn.warLevel)-npcShipCount(narn),arrival:c.arrival,customs:[c.ship.x,c.ship.y,c.ship.z],node:run.node}));
    assert.equal(narn.fleetWaves.filter(w=>w.clashId!==undefined).length,2);
    for(const pilot of [c.pilot,c.wingmate])assert.equal(missionHailsFor(region,pilot).filter(h=>h.id.endsWith(':event:resistance-raid')).length,1);
    assert.ok(run.receipts.some(s=>s.endsWith(':event:resistance-raid')));
    const waves=narn.fleetWaves.filter(w=>w.clashId!==undefined),first=waves.find(w=>w.faction==='narn').members[0];
    let fired=false;
    for(let i=0;i<160&&!first.withdrawal;i++){
      tickRegion(region,.5);fired ||= narn.shots.some(s=>s.ownerId===first.id&&s.weaponId==='heavyGuided');
    }
    assert.ok(fired&&first.withdrawal,'the authored raid fires an Anvil and breaks off');
    // A v7 graph reload retains the receipt even though live clashes are not persisted.
    region.missionGraph=structuredClone(region.missionGraph);narn.clash=undefined;
    narn.fleetWaves=narn.fleetWaves.filter(w=>w.clashId===undefined);
    advanceMissionSystem(region,.1,missionDefinitions);
    assert.equal(narn.fleetWaves.filter(w=>w.clashId!==undefined).length,0,'no replay after restore');
  }
});

test('Twilight reserves Narn through the surrender call and leaves a visiting wingmate free to meet ambient traffic',()=>{
  const {region,narn,pilot,wingmate,run,ship}=approach('declare',true,(_pilot,current,worlds)=>{
    assert.equal(current.node,'surrender');
    assert.equal(pendingAuthoredFleetEncounter(worlds.get('narn')),true);
    const scene=current.definitionSnapshot.nodes.surrender;
    scene.objective.systemId='wayfarer';
    assert.equal(pendingAuthoredFleetEncounter(worlds.get('narn')),false,'an unchosen branch cannot reserve Narn from a remote objective');
    delete scene.objective.systemId;
  });
  assert.equal(pendingAuthoredFleetEncounter(narn),true);
  assert.equal(liveMissionTraffic(narn),true);
  assert.equal(followupBlocked(narn,wingmate),true);
  const stop=region.get('wayfarer'),port=stop.sites.find(site=>site.kind==='port');
  narn.pilots.delete(wingmate.id);stop.pilots.set(wingmate.id,wingmate);
  for(const axis of ['x','y','z'])wingmate[axis]=(stop.gate[axis]+port[axis])/2;
  stop.traffic.push({...ship}, {missionEntity:true,hull:100});
  assert.equal(pendingAuthoredFleetEncounter(stop),false);
  assert.equal(liveMissionTraffic(stop),false);
  assert.equal(followupBlocked(stop,wingmate),false);
  let rolls=0;
  advanceFrontierEncounters(stop,1,()=>{},()=>{rolls++;return .99;});
  assert.equal(rolls,1,'the route still rolls with the mission active at Narn');
  region.missionOnline.delete(pilot.legalId);
  assert.equal(liveMissionTraffic(narn),false,'the only local member is offline');
  region.missionOnline.add(pilot.legalId);
  ship.missionRetiring=true;
  assert.equal(liveMissionTraffic(narn),false);
  run.receipts.push(`${run.id}:${run.node}:event:resistance-raid`);
  assert.equal(pendingAuthoredFleetEncounter(narn),false);
  ship.missionRetiring=false;run.stage='success';
  assert.equal(liveMissionTraffic(narn),false,'a finished run cannot reserve space even if its ship is still present');
});

// The raid's own admission rules, without Na’Kal's cover fight: that is a live mission fight, so in a crowded Narn it takes the raid's place (twilight-debt.test.mjs).
const raidAlone=run=>{const node=run.definitionSnapshot.nodes.declared;node.events=node.events.filter(event=>event.id==='resistance-raid');assert.equal(node.events.length,1);};
test('capacity, an existing clash and a live mission fight consume the optional attempt without a hail',()=>{
  for(const blocked of ['capacity','combat','clash']){
    const {region,narn,run}=approach('declare',false,raidOnly);raidAlone(run);
    if(blocked==='capacity'){
      const wave=narn.fleetWaves.find(w=>w.standing);let i=0;
      while(shipBudgetFor('narn',narn.warLevel)-npcShipCount(narn)>=3){const ship=structuredClone(wave.members[0]);ship.id='fill-'+i++;wave.members.push(ship);}
    }else if(blocked==='combat')narn.traffic.push({id:'other-combat',missionEntity:true,missionShipRole:'attacker',destroyed:false});
    else narn.clash.phase='abstract';
    if(blocked==='capacity'){
      let commits=0;advanceMissionSystem(region,3.1,missionDefinitions,()=>{commits++;});
      assert.equal(commits,0);assert.ok(!run.receipts.some(s=>s.endsWith(':event:resistance-raid')));
      advanceMissionSystem(region,20,missionDefinitions);
    }else advanceMissionSystem(region,3.1,missionDefinitions);
    assert.notEqual(narn.clash.phase,'live',blocked);
    assert.ok(run.receipts.some(s=>s.endsWith(':event:resistance-raid')));
    assert.ok(!(run.hailEvents??[]).some(h=>h.speaker==='Ha’Rin, by relay'));
  }
});

test('an archived v7 definition without the event keeps its prior behavior',()=>{
  const {region,narn,run}=approach();
  delete run.definitionSnapshot.nodes.declared.events;run.definitionSnapshot.version=7;run.definitionVersion=7;
  advanceMissionSystem(region,3.1,missionDefinitions);
  assert.notEqual(narn.clash.phase,'live');
  assert.ok(!run.receipts.some(s=>s.endsWith(':event:resistance-raid')));
});

test('a capacity wait launches once when a slot becomes free',()=>{
  const {region,narn,run}=approach('declare',false,raidOnly);raidAlone(run);const wave=narn.fleetWaves.find(w=>w.standing);
  while(shipBudgetFor('narn',narn.warLevel)-npcShipCount(narn)>=3){const ship=structuredClone(wave.members[0]);ship.id='temporary-fill-'+wave.members.length;wave.members.push(ship);}
  advanceMissionSystem(region,3.1,missionDefinitions);assert.equal(narn.clash.phase,'idle');
  wave.members=wave.members.filter(ship=>!ship.id.startsWith('temporary-fill-'));
  advanceMissionSystem(region,1,missionDefinitions);
  assert.equal(narn.clash.phase,'live');assert.equal(narn.fleetWaves.filter(w=>w.clashId!==undefined).length,2);
  assert.equal(run.receipts.filter(s=>s.endsWith(':event:resistance-raid')).length,1);
});

test('the normal-capacity authored raid fires its own Anvil at 30 Hz',()=>{
  const {region,narn,pilot,run}=approach();advanceMissionSystem(region,3.1,missionDefinitions);
  const waves=narn.fleetWaves.filter(w=>w.clashId!==undefined),raider=waves.find(w=>w.faction==='narn').members[0],target=waves.find(w=>w.faction==='centauri').members[0];
  Object.assign(pilot,{x:raider.x,y:raider.y+100,z:raider.z+100});
  assert.equal(waves.flatMap(w=>w.members).length,3);
  for(const ship of waves.flatMap(w=>w.members))assert.ok(encounterPositionClear(narn,ship,120),'raid clears port, gate and terrain');
  const flank=run.definitionSnapshot.nodes.run.optional.objective.position;
  assert.ok(Math.hypot(raider.x-flank[0],raider.y-flank[1],raider.z-flank[2])<2500,'raid is near the charted flank: '+Math.round(Math.hypot(raider.x-flank[0],raider.y-flank[1],raider.z-flank[2])));
  let shot,range;
  for(let i=0;i<750&&!shot;i++){
    tickRegion(region,1/30);shot=narn.shots.find(s=>s.ownerId===raider.id&&s.weaponId==='heavyGuided');
    if(shot)range=Math.hypot(raider.x-target.x,raider.y-target.y,raider.z-target.z);
  }
  assert.ok(shot,JSON.stringify({owner:raider.id,ammo:raider.mainAmmo,withdrawal:raider.withdrawal,range:Math.hypot(raider.x-target.x,raider.y-target.y,raider.z-target.z)}));
  assert.equal(raider.mainAmmo,2);assert.ok(range>0);
  assert.ok(nuclearLaunchesFor(narn,pilot).some(event=>event.id===shot.id),'the launch alerts the nearby pilot');
});

test('failed persistence rolls back the fleet append and event receipt',()=>{
  const {region,narn}=approach();const before=narn.fleetWaves.length;
  advanceMissionSystem(region,3.1,missionDefinitions,()=>{throw Error('save failed');});
  assert.equal(narn.fleetWaves.length,before);assert.notEqual(narn.clash.phase,'live');
  assert.ok(!region.missionGraph.runs.at(-1).receipts.some(s=>s.endsWith(':event:resistance-raid')));
});

test('authored and ambient raids clear the busy Narn gate',()=>{
  for(const mode of ['authored','ambient']){
    const {region,narn,run}=approach();
    if(mode==='authored')advanceMissionSystem(region,3.1,missionDefinitions);
    else{
      run.receipts.push(`${run.id}:${run.node}:event:resistance-raid`);
      narn.traffic=narn.traffic.filter(s=>!s.missionEntity);
      for(let i=0;i<1000&&shipBudgetFor('narn',narn.warLevel)-npcShipCount(narn)<4;i++)tickRegion(region,.5);
      narn.clash.timer=0;narn.watchSeconds=100;tickRegion(region,.5);
    }
    const raid=narn.fleetWaves.find(w=>w.clashId!==undefined&&w.faction==='narn');assert.ok(raid,mode);
    // A raider that was disabled before it was destroyed goes with its wave and never counts as departed.
    const first=raid.members[0],gone=()=>!!first.departed||!narn.fleetWaves.includes(raid);
    for(let i=0;i<1200&&!gone();i++)tickRegion(region,.5);
    assert.ok(gone(),mode+' raid departs despite busy service traffic');
  }
});
