import {adjacentRescueDispatch} from './frontier-encounters.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {createRegion,joinRegion,locate,regionalState,requestJump,tickRegion} from './regional.mjs';
import {serviceOrder} from './port-services.mjs';
import {setInput} from './flight.mjs';
import {vortexSeconds} from './jump-timing.mjs';
import {gateJumpSeconds} from './gate-pilot-transit.mjs';
import {gateFunnelPoint} from './gate-run.mjs';
import {placeAtSlot} from './gate-test-support.mjs';

test('separate seats travel and reunite through the two canonical routes',()=>{
  const region=createRegion();
  joinRegion(region,'courier','Courier');
  joinRegion(region,'escort','Escort');
  const world=()=>locate(region,'courier');
  const pilot=world().pilots.get('courier');
  let sequence=0;
  const step=(n=1)=>{for(let i=0;i<n;i++) tickRegion(region,1/30);};
  const command=(intent)=>{setInput(world(),'courier',{...intent,seq:++sequence});step();};
  function jump(destination) {
    // Gate staging: begin on the staging slot (the flight there is covered in gate-pilot-transit.test.mjs).
    placeAtSlot(world(),pilot);
    requestJump(world(),'courier',{destination});
    assert.equal(pilot.gateStage.destination,destination);
    if (world().pilots.has('escort')) {
      const observed=regionalState(region,'escort').pilots.find(ship=>ship.id==='courier');
      assert.equal(observed.jump,null);
      assert.equal(observed.gateStage.destination,destination);
      assert.equal(regionalState(region,'escort').jump,null);
    }
    // Input in the first tick is the key that requested the jump: ignored, and the staged ship leaves at once.
    command({fire:true,thrust:1});
    assert.equal(pilot.jump.phase,'charging');
    step(gateJumpSeconds*30-2);
    assert.notEqual(world().systemId,destination);
    assert.equal(pilot.jump.phase,'crossing');
    {const funnel=gateFunnelPoint(world().gate);assert.ok(pilot.z<funnel.z && pilot.z>funnel.z-40,'the run ends one tick short of the funnel point (the run is longer than the old gate-centre run, so the window is 40 m)');}
    step();
    assert.equal(world().systemId,destination);
    assert.equal(pilot.jump.phase,'arriving');
    step(vortexSeconds*30);
    assert.equal(pilot.jump,null);
    assert.equal(world().shots.length,0);
    assert.equal(pilot.input.fire,false);
  }
  function dock(portId) {
    const site=world().sites.find(site=>site.id===portId);
    Object.assign(pilot,{x:site.x,y:site.y,z:site.z});
    command({interact:true});
    assert.equal(pilot.portId,portId);
  }
  requestJump(world(),'courier',{destination:'new_harbor'});
  // Any range is accepted: the ship starts staging rather than jumping. An unlinked destination is refused.
  assert.equal(pilot.jump,undefined);assert.equal(pilot.gateStage.destination,'new_harbor');
  placeAtSlot(world(),pilot);
  // The reach limit is gone, so meridian_spur is a valid (two hop) destination now; an unknown system is still refused.
  requestJump(world(),'courier',{destination:'nowhere'});
  assert.equal(pilot.jump,undefined);assert.equal(pilot.gateStage.destination,'new_harbor','a refused request leaves the current staging alone');
  pilot.gateStage=null;
  const original=world().objective;
  jump('new_harbor');
  const local=regionalState(region,'courier'),remote=regionalState(region,'escort');
  assert.equal(local.pilots.length,1);
  assert.equal(remote.pilots.length,1);
  assert.equal(remote.party.find(p=>p.id==='courier').systemId,'new_harbor');
  assert.equal(local.sites.some(s=>s.id==='signal'),false);
  assert.deepEqual(local.targets.map(target=>target.id),['harbor-pirate']);
  dock('harbor');
  requestJump(world(),'courier',{destination:'meridian_spur'});
  assert.equal(pilot.jump,null);
  command({});command({interact:true});
  jump('meridian_spur');
  assert.equal(world().targets[0].id,'spur-drone');
  dock('spur');
  assert.equal(pilot.account.credits,120);
  command({});command({interact:true});
  jump('new_harbor');jump('epsilon');
  assert.equal(world().objective,original);
  assert.equal(regionalState(region,'escort').pilots.find(p=>p.id==='courier').account,undefined);
});


test('a gate relay identifies a live adjacent freighter and stops advertising a resolved call',()=>{
  const region=createRegion(),origin=region.get('epsilon');
  joinRegion(region,'responder','Responder');
  const pilot=origin.pilots.get('responder');
  assert.ok(adjacentRescueDispatch.get(origin)(pilot,()=>.2));
  const state=regionalState(region,pilot.id),[relay]=state.nearbyDistress;
  assert.equal(state.distress,null);
  assert.ok(state.routes.some(route=>route.hops===1 && route.destination===relay.systemId));
  const source=region.get(relay.systemId),event=source.frontierEncounter;
  assert.equal(relay.freighterId,event.freighterId);
  assert.equal(source.raiders.find(ship=>ship.id===relay.freighterId).name,relay.name);
  assert.equal(event.rescue.crew.length,0);
  event.rescue.stage='safe';
  assert.deepEqual(regionalState(region,pilot.id).nearbyDistress,[]);
});
