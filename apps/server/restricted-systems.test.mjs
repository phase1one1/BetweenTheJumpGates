import {gateEntrance} from '../../packages/sim/jump-timing.mjs';
import {hullDistance,hullBound} from '../../packages/sim/compound-sweep.mjs';
import {designBoxes,orientBoxes} from '../../packages/sim/station-envelopes.mjs';
import {gateLocal} from '../../packages/sim/gate-frame.mjs';
import {approachDepth} from '../../packages/sim/gate-lane.mjs';
import {planetBody} from '../../packages/sim/planet-flight.mjs';
import {stationBodies,stationOrigin} from '../../packages/sim/station-bodies.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {createRegion,regionalState,requestJump,tickRegion,locate} from '../../packages/sim/regional.mjs';
import {addPilot} from '../../packages/sim/flight.mjs';
import {placeAtSlot} from '../../packages/sim/gate-test-support.mjs';
import {attachRestrictedSystems} from './restricted-systems.mjs';

for(const [entry,mid,end,entitlement] of [
  ['valens_passage','vorlon_approach','vorlon_homeworld',{compact:'vorlon'}],
  ['sigma_957','zhadum',null,{compact:'shadow'}],
  ['farpoint_relay','outer_veil','silent_archive',{haven:true}],
]) test('personal clearance and snapshot privacy at '+entry,()=>{
  const region=createRegion();attachRestrictedSystems(region);
  const origin=region.get(entry);
  addPilot(origin,'driver','Driver');addPilot(origin,'guest','Guest');
  const driver=origin.pilots.get('driver'),guest=origin.pilots.get('guest');
  function jump(p,target) {
    const local=locate(region,p.id);
    placeAtSlot(local,p,p===driver?0:1);
    requestJump(local,p.id,{destination:target});
  }
  const tick=()=>{
    for(let i=0;i<1800 && (driver.jump||driver.gateStage);i++)tickRegion(region,1/30);
    assert.ok(!driver.jump && !driver.gateStage,'Flight control released the pilot after the gate sequence');
  };
  jump(guest,mid);assert.equal(guest.jump,undefined);
  assert.ok(!JSON.stringify(regionalState(region,'guest')).includes(mid));
  driver.account.patrons=entitlement;
  jump(driver,mid);assert.equal(driver.gateStage.destination,mid);
  driver.account.patrons={};tick();assert.equal(locate(region,'driver'),origin);
  driver.account.patrons=entitlement;
  jump(driver,mid);tick();
  assert.equal(locate(region,'driver').systemId,mid);
  assert.equal(regionalState(region,'driver').portDirectory[0].id,mid+'-port');
  const restricted=locate(region,'driver');
  const secret=restricted.privatePort.services.bar.venue.contacts[0].greeting;
  assert.ok(!JSON.stringify(regionalState(region,'driver')).includes(secret));
  Object.assign(driver,{docked:true,portId:restricted.privatePort.id});
  assert.equal(regionalState(region,'driver').portDirectory[0].services.bar.venue.contacts[0].greeting,secret);
  assert.equal(regionalState(region,'guest').party.find(p=>p.id==='driver').systemId,null);
  assert.ok(!JSON.stringify(regionalState(region,'guest')).includes(mid));
  assert.ok(!JSON.stringify(regionalState(region,'guest')).includes(secret));
  driver.account.patrons={};
  assert.deepEqual(regionalState(region,'driver').portDirectory,[]);
  driver.account.patrons=entitlement;
  Object.assign(driver,{docked:false,portId:null});
  if(end) {jump(driver,end);tick();assert.equal(locate(region,'driver').systemId,end);jump(driver,mid);tick();}
  jump(driver,entry);tick();assert.equal(locate(region,'driver').systemId,entry);
});

// Station clearance relaxed from 2 km to 1.8 km (owner 2026-12-05): the radial gates leave Silent Archive's mouth 1.94 km from its station hull.
const STATION_CLEARANCE=1800;
test('all public and restricted gate entrances clear the origin by two kilometres and station hulls by 1.8 km',()=>{
  const region=createRegion();attachRestrictedSystems(region);
  for(const world of region.values()){
    const mouth=gateEntrance(world.gate);
    const radial=Math.hypot(mouth.x,mouth.y,mouth.z);
    // Radial gates (phase 2) sit up to 3.6 km out; gates are laid out from the pre-redesign hulls, so the station models never move one.
    assert.ok(radial>=2000 && radial<=3600,world.systemId+' mouth distance '+radial);
    const gateBody=stationBodies(world).find(body=>body.id===world.gate.id);
    assert.equal(gateBody.x,world.gate.x,world.systemId+' physical rails follow gate offset');
    assert.ok(hullDistance(gateBody,planetBody,gateBody.boxes)>planetBody.radius+planetBody.clearance,
      world.systemId+' physical gate rails clear planet');
    // Layout hulls (which place the gate) and the redesigned hulls of 2026-12-05 (up to about 160 m further forward)
    // both clear 1.8 km (owner 2026-12-05); the gate-lane check is in station-envelopes.test.mjs.
    for(const [layout,min] of [[true,STATION_CLEARANCE],[false,STATION_CLEARANCE]])for(const station of stationBodies(world,{layout}).filter(body=>body.id!==world.gate.id)){
      for(const box of station.boxes){
        const d=Math.hypot(mouth.x-station.x-box.x,mouth.y-station.y-box.y,mouth.z-station.z-box.z);
        const sphereClearance=d-Math.hypot(box.hx,box.hy,box.hz);
        const axialClearance=station.pitch || station.yaw || box.pitch || box.yaw ? 0 :
          Math.abs(mouth.z-station.z-box.z)-box.hz;
        assert.ok(Math.max(axialClearance,sphereClearance)>=min,world.systemId+' station clearance'+(layout?' (layout)':''));
      }
    }
  }
});

test('restricted orbital ports use their station design envelope, clear of the berth and the gate lane',()=>{
  const region=createRegion();attachRestrictedSystems(region);
  let checked=0;
  for(const world of region.values()){
    const site=world.sites.find(s=>s.kind==='port'&&!s.surface&&designBoxes(s.id));
    if(!site)continue;
    const body=stationBodies(world).find(b=>b.id===site.id);
    assert.equal(body.boxes.length,orientBoxes(designBoxes(site.id),site.departure).length,site.id+' uses the design boxes');
    assert.ok(hullDistance(body,site,body.boxes)>=20,site.id+' berth point clear of the hull');
    const local=gateLocal(world.gate,stationOrigin(site,false));
    assert.ok(-local.z-hullBound(body.boxes)>=approachDepth+200,site.id+' hull stays out of the gate lane');
    checked++;
  }
  assert.ok(checked>=3,'restricted designed ports checked: '+checked);
});
