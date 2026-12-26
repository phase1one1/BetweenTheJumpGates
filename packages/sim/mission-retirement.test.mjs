import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {testMissionPredicate} from './mission-graph.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {applyMissionEffect,findMissionEntities,moveMissionEntities,retireMissionEntities,releaseSpentMissionGroups,rememberMissionEntities} from './mission-scenarios.mjs';
import {compoundSweep,hullBound,hullDistance} from './compound-sweep.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {gateLocal,gatePoint} from './gate-frame.mjs';
import {gateApproachDistance,contactSpeedLimit,gateClipZ} from './jump-timing.mjs';
import {moveWithdrawingRaiders} from './gate-withdrawal.mjs';
import {capitalLaneOffset,capitalWaiting,missionStageDistance,stagingTolerance} from './mission-gate-queue.mjs';
import {stationBodies} from './station-bodies.mjs';
import {gateFunnelPoint} from './gate-run.mjs';

function scene(id,node){
  const region=createRegion(),world=region.get('epsilon');
  const definitionSnapshot=missionDefinitions.find(d=>d.id===id);
  const run={id:'retirement',title:definitionSnapshot.title,stage:'active',node,definitionSnapshot,
    members:[],groups:{},receipts:[]};
  const spawn=effect=>{
    applyMissionEffect(region,{},run,effect,'spawn-'+effect.group);
    return findMissionEntities(region,run,effect.group);
  };
  const step=()=>moveMissionEntities(region,run,.1);
  return {region,world,run,spawn,step,battle:definitionSnapshot.nodes[node]};
}

for(const terminal of [true,false])test('Sanctuary recovers Alpha Wing '+(terminal?'on terminal cleanup':'after release with no crew online'),()=>{
  const {region,world,run,spawn,step,battle}=scene('ch2-twilight','sanctuaryBattle');
  const wings=battle.events.find(event=>event.id==='alpha-launch').effects;
  const ships=wings.flatMap(spawn);
  assert.ok(ships.length>2);
  const port=world.sites.find(site=>site.id==='station');
  // The local pilots finish a sortie out by the gate. Even an occupied
  // aperture should have no bearing on their trip back to Babylon 5.
  world.fleetGateBlocked=true;
  ships.forEach((ship,i)=>Object.assign(ship,gatePoint(world.gate,300+i*60,50,-700)));
  if(terminal){
    run.stage='success';
    retireMissionEntities(region,run);
  }else applyMissionEffect(region,{},run,{type:'release',groups:wings.map(effect=>effect.group),depart:true},'release');
  step();
  assert.ok(ships.every(ship=>ship.missionRetiring&&!ship.missionDeparted));
  for(let i=0;i<300&&!ships.every(ship=>ship.missionDeparted);i++)step();
  for(const ship of ships){
    assert.ok(!ship.missionGateApproach&&!ship.missionGateRun&&!ship.missionVortex);
    assert.ok(ship.missionDeparted&&ship.despawned&&ship.speed<=contactSpeedLimit);
    assert.deepEqual(run.groups[ship.missionGroup].outcomes[ship.id].exit,{kind:'dock',target:'station'});
    assert.ok(Math.hypot(ship.x-port.x,ship.y-port.y,ship.z-port.z)<=port.radius);
  }
});

test('the enlarged bow stays clear of the clipping plane while waiting for a gate',()=>{
  for(const hullId of ['hyperion','vorchan','tloth','tinashi','white-star','sharlin','omega']){
    const ship={hullId};
    assert.ok(-missionStageDistance(ship)+hullBound(shipBoxes(ship))+stagingTolerance<gateClipZ,hullId);
  }
  assert.equal(missionStageDistance({hullId:'starfury'}),gateApproachDistance);
});

test('four Earthforce destroyers get priority and sweep clear of every rail on one opening',()=>{
  const {world,region,run,spawn,step,battle}=scene('ch3-severed-dreams','secede');
  const wave=battle.enter.find(effect=>effect.group==='ef-destroyer'&&effect.type==='spawn');
  const ships=spawn({...wave,ships:[{...wave.ships[0],count:4}]});
  for(let i=0;i<200&&ships.some(ship=>ship.missionGateIncoming);i++)step();
  assert.equal(ships.length,4);
  assert.ok(ships.every(ship=>!ship.missionGateIncoming));
  applyMissionEffect(region,{},run,{type:'release',groups:[wave.group],depart:true},'release');
  const gate=world.gate,rails=stationBodies(world).find(body=>body.id==='gate');
  const lanes=[[0,-1],[1,0],[-1,0],[0,1]];
  const pose=(x,y,z)=>({...gatePoint(gate,x,y,z),yaw:gate.yaw});
  const end=gateLocal(gate,gateFunnelPoint(gate)).z;
  world.fleetGateBlocked=true;
  for(const [i,ship] of ships.entries()){
    const [x,y]=lanes[i].map(v=>v*capitalLaneOffset),depth=missionStageDistance(ship);
    Object.assign(ship,pose(x,y,-depth),{pitch:0,roll:0,vx:0,vy:0,vz:0,speed:0});
    for(let k=0;k<16;k++){
      const angle=k*Math.PI/8,at=z=>pose(x+stagingTolerance*Math.cos(angle),y+stagingTolerance*Math.sin(angle),z);
      assert.equal(compoundSweep(at(-depth),at(end),shipBoxes(ship),rails,rails,rails.boxes),null,'edge of lane clears the physical gate');
    }
  }
  step();
  assert.ok(capitalWaiting(world)&&ships.every(ship=>!ship.missionGateRun));
  world.fleetGateBlocked=false;
  step();
  assert.ok(ships.every(ship=>ship.missionGateRun?.parallel),'the four lanes share a single opening');
  for(const [i,a] of ships.entries())for(const b of ships.slice(i+1)){
    const atDepth=ship=>{const at=gateLocal(gate,ship);return pose(at.x,at.y,end);};
    assert.equal(compoundSweep(a,atDepth(a),shipBoxes(a),b,atDepth(b),shipBoxes(b)),null,'adjacent hulls stay separate');
  }
  for(let i=0;i<50;i++)step();
  assert.ok(ships.every(ship=>ship.missionDeparted&&ship.missionGateRun));
});

test('wide Sanctuary battlecruisers clear the gate individually',()=>{
  const {world,region,run,spawn,step,battle}=scene('ch2-twilight','sanctuaryBattle');
  const warship=battle.events.find(event=>event.id==='warship-entry').effects[0];
  const ships=[...spawn(warship),...spawn({...warship,group:'another-cruiser'})];
  assert.equal(ships.length,2);
  for(let i=0;i<100;i++)step();
  run.stage='failure';
  retireMissionEntities(region,run);
  for(let i=0;i<800&&!ships.every(ship=>ship.missionDeparted);i++){
    step();
    assert.ok(world.traffic.filter(ship=>ship.missionGateRun&&!ship.missionDeparted).length<=1);
  }
  assert.ok(ships.every(ship=>ship.missionGateRun&&!ship.missionGateRun.parallel&&ship.missionDeparted));
  for(const ship of ships)assert.deepEqual(run.groups[ship.missionGroup].outcomes[ship.id].exit,{kind:'gate'});
});

test('a withdrawing capital yields to an active transit and to a staging pilot, then takes priority over queued traffic',()=>{
  const {world,region,run,spawn,step,battle}=scene('ch3-severed-dreams','secede');
  const [omega]=spawn(battle.enter.find(effect=>effect.group==='ef-destroyer'&&effect.type==='spawn'));
  for(let i=0;i<50;i++)step();
  assert.ok(!omega.missionGateIncoming);
  applyMissionEffect(region,{},run,{type:'release',groups:['ef-destroyer'],depart:true},'release');
  const crossing={id:'crossing',hull:50,withdrawal:'transit',gateTime:0};
  world.targets.push(crossing);
  for(let i=0;i<500&&!capitalWaiting(world);i++)step();
  assert.ok(capitalWaiting(world)&&!omega.missionGateRun);
  crossing.withdrawal='escaped';
  addPilot(world,'visitor','Visitor');
  const pilot=world.pilots.get('visitor');
  pilot.gateStage={};
  step();
  assert.ok(!omega.missionGateRun);
  pilot.gateStage=null;
  const waiting={id:'waiting',hull:50,hullId:'starfury',withdrawal:'approach',...gatePoint(world.gate,0,0,-gateApproachDistance)};
  world.targets.push(waiting);
  const inbound=spawn(battle.events.find(e=>e.id==='second-launch').effects.find(e=>e.group==='ef-pair'&&e.type==='spawn'));
  moveWithdrawingRaiders(world,.1);
  step();
  assert.ok(omega.missionGateRun);
  assert.equal(waiting.withdrawal,'approach');
  assert.ok(inbound.every(ship=>ship.missionGateIncoming.phase==='waiting'));
  for(let i=0;i<50&&!omega.missionDeparted;i++)step();
  assert.ok(omega.missionDeparted&&!capitalWaiting(world));
  step();
  assert.ok(inbound.some(ship=>ship.missionGateIncoming.phase==='charge'));
});

function recoveryScene({berth=false}={}){
  const {region,run,spawn,step,battle}=scene('ch3-shadow-dancing','coverCivilians');
  const world=region.get('gorash');
  const [carrier]=spawn(run.definitionSnapshot.nodes.launchConvoy.enter.find(effect=>effect.group==='evac-screen'));
  const wing=battle.enter.find(effect=>effect.group==='civilian-screen');
  const fighters=spawn({...wing,...(berth&&{returnPortId:'gorash-port'})});
  const order={type:'release',groups:[wing.group],depart:true,recoverGroup:carrier.missionGroup};
  applyMissionEffect(region,{},run,order,'recover');
  // The next step mentions only the wing. The parent stays until the
  // rendezvous succeeds, the parent leaves or the recovery times out.
  run.definitionSnapshot={nodes:{recovery:{objective:{type:'wait',seconds:0,
    until:{groupExited:{group:wing.group,kind:'carrier',target:'evac-screen',min:fighters.length}}}}}};
  run.node='recovery';
  const advance=()=>{
    releaseSpentMissionGroups(region,run,run.definitionSnapshot);
    step();
    rememberMissionEntities(region,run);
  };
  return {world,region,run,carrier,fighters,advance};
}

test('the Gorash screen catches a moving Resolute before the otherwise spent parent retires',()=>{
  const {run,carrier,fighters,advance}=recoveryScene();
  const start=carrier.x;
  Object.assign(carrier,{missionPost:[start+3000,carrier.y,carrier.z],missionPostSpeed:65});
  const record=run.groups['civilian-screen'];
  advance();
  assert.ok(fighters.every(ship=>ship.missionRetiring&&!record.outcomes[ship.id].exit));
  const caught=new Set();
  for(let frame=0;frame<900&&caught.size<fighters.length;frame++){
    advance();
    assert.ok(!carrier.missionRetiring);
    for(const ship of fighters)if(ship.missionDeparted&&!caught.has(ship.id)){
      assert.deepEqual(record.outcomes[ship.id].exit,{kind:'carrier',target:'evac-screen'});
      assert.ok(hullDistance(carrier,ship,shipBoxes(carrier))<=hullBound(shipBoxes(ship))+15);
      assert.ok(Math.hypot(ship.vx-carrier.vx,ship.vy-carrier.vy,ship.vz-carrier.vz)<=contactSpeedLimit);
      caught.add(ship.id);
    }
  }
  assert.equal(caught.size,fighters.length);
  assert.ok(testMissionPredicate(run.definitionSnapshot.nodes.recovery.objective.until,{},run));
  assert.ok(carrier.x>start+100);
  advance();
  assert.ok(carrier.missionRetiring);
});

test('a lost recovery target falls back to a home berth and a blocked gate never records a crossing',()=>{
  for(const berth of [true,false]){
    const {world,run,carrier,fighters,advance}=recoveryScene({berth});
    const port=world.sites.find(site=>site.id==='gorash-port');
    world.fleetGateBlocked=true;
    advance();
    carrier.destroyed=true;
    for(const [i,ship] of fighters.entries())Object.assign(ship,berth?
      {x:port.x+100+i*60,y:port.y,z:port.z}:gatePoint(world.gate,0,50,-gateApproachDistance-200-i*100));
    for(let frame=0;frame<1000&&!fighters.every(ship=>ship.missionDeparted);frame++)advance();
    for(const ship of fighters){
      const outcome=run.groups[ship.missionGroup].outcomes[ship.id];
      assert.ok(outcome.departed&&!ship.missionGateRun);
      assert.deepEqual(outcome.exit,berth?{kind:'dock',target:port.id}:{kind:'cleanup'});
      assert.equal(testMissionPredicate({groupExited:{group:ship.missionGroup,kind:'gate'}},{},run),false);
      assert.equal(testMissionPredicate({groupExited:{group:ship.missionGroup,kind:'dock',target:port.id}},{},run),berth);
    }
  }
});

test('the wing uses the gate if the parent explicitly withdraws',()=>{
  const {world,run,region,carrier,fighters,advance}=recoveryScene();
  applyMissionEffect(region,{},run,{type:'release',groups:[carrier.missionGroup],depart:true},'withdraw');
  for(const [i,ship] of fighters.entries())Object.assign(ship,gatePoint(world.gate,150+i*50,10,-gateApproachDistance-400));
  for(let frame=0;frame<800&&!fighters.every(ship=>ship.missionDeparted);frame++)advance();
  for(const ship of fighters)assert.deepEqual(run.groups[ship.missionGroup].outcomes[ship.id].exit,{kind:'gate'});
});

test('an unreachable parent is released once the recovery clock expires',()=>{
  const {run,carrier,fighters,advance}=recoveryScene();
  for(const ship of fighters)ship.missionRecoverElapsed=89.95;
  advance();
  assert.ok(fighters.every(ship=>!ship.missionRecoverGroup&&!ship.missionExit));
  advance();
  assert.ok(carrier.missionRetiring);
});

test('a gate crossing in a parallel escort leaves no live hull once the other task is complete',()=>{
  const {region,run,spawn,step,battle}=scene('ch3-shadow-dancing','coverCivilians');
  const [ward]=spawn(battle.enter.find(effect=>effect.group==='last-light'));
  const world=region.get('gorash');
  const definition={nodes:{parallel:{objective:{type:'all',objectives:[battle.objective,{type:'disable',group:'scout'}]}},
    report:{objective:{type:'wait',seconds:10}}}};
  run.node='parallel';run.definitionSnapshot=definition;
  addPilot(world,'pilot','Pilot');
  run.members=[{id:'pilot'}];
  Object.assign(ward,gatePoint(world.gate,0,0,-gateApproachDistance));
  for(let i=0;i<100&&!ward.missionGateDone;i++)step();
  assert.equal(run.groups['last-light'].outcomes[ward.id].exit.kind,'gate');
  releaseSpentMissionGroups(region,run,definition);
  assert.ok(world.traffic.includes(ward),'the other task is still open');
  run.node='report';run.history=[{node:'parallel',completed:{outcome:'success'}},{node:'report'}];
  releaseSpentMissionGroups(region,run,definition);
  assert.ok(!world.traffic.includes(ward));
});

test('Quiet Ash takes only its new local berth after transit, and prior gate evidence is cleared',()=>{
  for(const home of [true,false]){
    const {region,run,spawn,battle,step}=scene('ch1-mind-war','depart');
    const [ship]=spawn({...battle.enter.find(effect=>effect.group==='quiet-ash'),returnPortId:'harbor'});
    const crossing={...run.definitionSnapshot.nodes.crossing.enter.find(effect=>effect.type==='transit')};
    if(!home)delete crossing.returnPortId; // emulate a legacy transit without a receiving berth
    ship.missionExit={kind:'gate'};ship.missionGateDone=true;
    rememberMissionEntities(region,run);
    const record=run.groups['quiet-ash'];
    assert.equal(record.outcomes[ship.id].exit.kind,'gate');
    assert.ok(testMissionPredicate({groupExited:{group:ship.missionGroup,kind:'gate'}},{},run));
    applyMissionEffect(region,{},run,crossing,'crossing');
    assert.equal(record.outcomes[ship.id].exit,undefined);
    assert.equal(ship.missionExit,undefined);
    assert.equal(record.config.returnPortId,home?'wayfarer-port':undefined);
    applyMissionEffect(region,{},run,{type:'release',depart:true,groups:['quiet-ash']},'release');
    for(let i=0;i<1800&&!ship.missionDeparted;i++)step();
    assert.deepEqual(record.outcomes[ship.id].exit,home?{kind:'dock',target:'wayfarer-port'}:{kind:'gate'});
  }
});

test('a group listed in `stays` remains until that step is over; without it the group goes home at once',()=>{
  for(const stays of [true,false]){
    const {region,run,spawn,battle}=scene('ch3-shadow-dancing','coverCivilians');
    const [ship]=spawn(battle.enter.find(effect=>effect.group==='civilian-screen'));
    const definition={nodes:{fight:{objective:{type:'wait',seconds:1},onSuccess:'talk'},talk:{objective:{type:'wait',seconds:1},onSuccess:'home',...(stays&&{stays:['civilian-screen']})},home:{objective:{type:'wait',seconds:1}}}};
    run.definitionSnapshot=definition;
    for(const node of ['fight','talk']){run.node=node;releaseSpentMissionGroups(region,run,definition);if(stays)assert.ok(!ship.missionRetiring,'still there in '+node);}
    run.node='home';releaseSpentMissionGroups(region,run,definition);
    assert.ok(ship.missionRetiring);
  }
});
