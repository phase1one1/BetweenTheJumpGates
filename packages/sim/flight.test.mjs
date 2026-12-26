import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculatePowerReference } from '../../tools/reference/power-v1.mjs';
import { flightLoadouts } from './flight-content.mjs';
import { addPilot, clearInput, createWorld, meridian, removePilot, setInput, snapshot, speedGovernorSeconds, tick } from './flight.mjs';

function session() {
  const world = createWorld();
  addPilot(world, 'captain', 'Captain');
  // These tests measure the drives themselves. The surge a power change gives (power-surge.test.mjs) stays on its cooldown.
  world.pilots.get('captain').powerSurge = { channel: 'engines', remaining: 0, cooldown: 1e6 };
  const nextSequence = new Map();
  return {
    world,
    state: () => snapshot(world),
    step(input = {}, pilotId = 'captain') {
      const seq = nextSequence.get(pilotId) ?? 0;
      assert.equal(setInput(world, pilotId, { ...input, seq }), true);
      nextSequence.set(pilotId, seq + 1);
      tick(world, 1 / 30);
    },
  };
}

function approach(sortie, siteId, pilotId = 'captain') {
  for (let i = 0; i < 720; i++) {
    const { sites, pilots } = sortie.state();
    const pilot = pilots.find(({ id }) => id === pilotId);
    const site = sites.find(({ id }) => id === siteId);
    const x = site.x - pilot.x;
    const y = site.y - pilot.y;
    const z = site.z - pilot.z;
    const distance = Math.hypot(x, y, z);
    if (distance < site.radius - 15 && Math.abs(pilot.speed) <= 26) return;
    const yaw = Math.atan2(x, z) - pilot.yaw;
    const yawError = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    const pitchError = Math.atan2(y, Math.hypot(x, z)) - pilot.pitch;
    const { ratedAcceleration } = sortie.world.pilots.get(pilotId);
    const stoppingDistance = ratedAcceleration ? pilot.speed ** 2 / (2 * ratedAcceleration) : 0;
    const aligned = Math.hypot(yawError, pitchError) < .035;
    const brake = distance <= site.radius - 20 + stoppingDistance || (!aligned && pilot.speed > 1);
    sortie.step({
      turn: yawError * 7,
      look: pitchError * 7,
      thrust: aligned && !brake ? 1 : 0,
      brake,
      power: 'engines',
    }, pilotId);
  }
  assert.fail(`Could not reach ${siteId}`);
}

test('nothing is placed in front of Babylon 5: the retired Wayfarer beacon is gone and its input does nothing', () => {
  const sortie = session();
  const { sites, objective } = sortie.state();
  assert.deepEqual(sites.map(({ id }) => id).slice(0, 1), ['station']);
  assert.equal(sites.some(({ id, name }) => id === 'signal' || /Wayfarer Beacon/.test(name)), false);
  assert.equal(sites.every(({ kind }) => ['port', 'gate'].includes(kind)), true);
  assert.equal(objective.stage, 'free');
  assert.equal('beaconScanned' in objective, false);
  // The scan key and the old decision input no longer start anything.
  sortie.step({ interact: true, choice: 'rescue' });
  sortie.step({ interact: true, choice: 'survey' });
  assert.equal(sortie.state().objective.stage, 'free');
  assert.equal(sortie.state().objective.choice, '');
  assert.deepEqual(sortie.state().traffic.filter(({ id }) => id === 'rescue-cutter' || id === 'beacon-tender'), []);
});

test('two pilots dock independently and one can relaunch without changing room progress', () => {
  const sortie = session();
  addPilot(sortie.world, 'visitor', 'Visitor');
  // The opening view now lies within Babylon's centered docking envelope.
  sortie.world.pilots.get('visitor').z=265;
  approach(sortie, 'station');
  sortie.step({ interact: true });
  const captain = sortie.state().pilots[0];
  assert.equal(captain.docked, true);
  assert.equal(captain.speed, 0);
  assert.equal(sortie.state().pilots[1].docked, false);

  sortie.step({ interact: true, fire: true, thrust: 1 });
  assert.deepEqual(sortie.state().pilots[0], {...captain, ackSeq: captain.ackSeq + 1});
  assert.deepEqual(sortie.state().shots, []);
  sortie.step({ interact: true }, 'visitor');
  assert.equal(sortie.state().pilots[1].docked, false);
  approach(sortie, 'station', 'visitor');
  sortie.step({ interact: true }, 'visitor');
  assert.equal(sortie.state().pilots[1].docked, true);
  assert.deepEqual(sortie.state().pilots[0], {...captain, ackSeq: captain.ackSeq + 1});

  sortie.step({ interact: true, thrust: 1, kinetic: true });
  const [launched, visitor] = sortie.state().pilots;
  const station = sortie.state().sites.find(({ id }) => id === 'station');
  assert.equal(launched.docked, false);
  assert.equal(launched.ammo, captain.ammo);
  assert.equal(launched.speed, 0);
  assert.equal(launched.yaw, 0);
  assert.ok(launched.z > station.z + station.radius);
  assert.equal(visitor.docked, true);
  sortie.step({ thrust: 1 });
  assert.ok(sortie.state().pilots[0].speed > 0);
});

test('pulse beam resolves immediately, coilgun traverses space, and both consume their fitted resources', () => {
  const sortie = session();
  // Isolate weapon travel/damage from the public practice-range layout.
  Object.assign(sortie.world.targets[0],{x:0,y:0,z:300});
  sortie.step({ fire: true, kinetic: true, power: 'weapons' });
  const initial = sortie.state();
  assert.deepEqual(initial.shots.map(({ kind }) => kind), ['energy']);
  assert.equal(initial.shots[0].primitive,'beam');
  assert.ok(initial.shots[0].range < 300 && initial.shots[0].range > 250);
  assert.ok(initial.targets[0].shield < initial.targets[0].maxShield);
  assert.equal(initial.targets[0].hp,initial.targets[0].maxHp);
  assert.ok(initial.pilots[0].capacitor < 100);
  assert.equal(initial.pilots[0].ammo, 30);
  assert.ok(initial.pilots[0].weaponPower > 0.55 && initial.pilots[0].weaponPower < 1);
  for (let i = 0; i < 22; i++) sortie.step({ kinetic:true });
  sortie.step({});
  assert.equal(sortie.state().pilots[0].ammo,29);
  assert.ok(sortie.state().shots.some(s=>s.primitive==='charged_projectile'));
  for (let i = 0; i < 20; i++) sortie.step({ power: 'weapons' });
  assert.ok(sortie.state().targets[0].hp < initial.targets[0].hp);
  for (let i = 0; i < 120; i++) sortie.step({kinetic:i%30!==29});
  assert.equal(sortie.state().targets[0].hp, 0);
  assert.equal(sortie.state().objective.remaining, 2);
});

test('steering, power changes and expired input leave world velocity unchanged while coasting', () => {
  const sortie = session();
  for (let i = 0; i < 30; i++) sortie.step({ thrust: 1, strafe: .4, lift: .3, flightAssist:false });
  const before = sortie.state().pilots[0];
  for (let i = 0; i < 30; i++) sortie.step({ turn: 1, look: .4, roll: .3, power:'weapons' });
  for (let i = 0; i < 30; i++) tick(sortie.world, 1 / 30);
  const coast = sortie.state().pilots[0];
  assert.notEqual(coast.yaw, before.yaw);
  assert.notEqual(coast.pitch, before.pitch);
  assert.notEqual(coast.roll, before.roll);
  for (const axis of ['x', 'y', 'z']) {
    assert.equal(coast[`v${axis}`], before[`v${axis}`]);
    assert.ok(Math.abs(coast[axis] - before[axis] - before[`v${axis}`] * 2) < 1e-8);
  }
  const pilot = sortie.world.pilots.get('captain');
  assert.equal(coast.engineDrawJ, pilot.engineAvailableW * meridian.idleFraction / 30);
});

test('directional thrust preserves perpendicular drift and brake overrides thrust', () => {
  const sortie = session();
  for (let i = 0; i < 15; i++) sortie.step({ thrust: 1, flightAssist:false });
  const before = sortie.state().pilots[0];
  sortie.step({ strafe: 1 });
  const strafing = sortie.state().pilots[0];
  assert.ok(strafing.vx > 0);
  assert.equal(strafing.vz, before.vz);
  sortie.step({ thrust: -1 });
  const reversing = sortie.state().pilots[0];
  assert.ok(reversing.vz < strafing.vz);
  assert.equal(reversing.vx, strafing.vx);
  sortie.step({ brake: true, strafe: 1, lift: 1 });
  const braking = sortie.state().pilots[0];
  assert.ok(braking.speed < reversing.speed);
  assert.equal(braking.vy, reversing.vy);
  assert.ok(Math.abs(braking.vx / braking.vz - reversing.vx / reversing.vz) < 1e-8);
  for (let i = 0; i < 90; i++) sortie.step({ brake: true });
  assert.equal(sortie.state().pilots[0].speed, 0);
  sortie.step({ strafe: 1, lift: 1 });
  assert.ok(sortie.state().pilots[0].vx > 0 && sortie.state().pilots[0].vy > 0);
});

test('overspeed bleeds on the governor curve and thrust never raises it', () => {
  const sortie = session();
  const pilot = sortie.world.pilots.get('captain');
  pilot.x = -1000; // clear of the giant asteroid that sits on the old x=2000 lane in this system
  for (let i = 0; i < 180; i++) sortie.step({ thrust: 1, power: 'engines' });
  const topSpeed = sortie.state().pilots[0];
  assert.ok(Math.abs(topSpeed.vz - topSpeed.speedLimit) < 1e-8);
  let last = topSpeed.speed;
  for (let i = 0; i < 60; i++) {
    sortie.step({ thrust: 1, power: 'weapons' });
    const now = sortie.state().pilots[0];
    assert.ok(now.speed <= last + 1e-9);
    last = now.speed;
  }
  const overspeed = sortie.state().pilots[0];
  assert.ok(overspeed.speed > overspeed.speedLimit, 'still above the reduced limit after 2 s');
  assert.ok(overspeed.speed < topSpeed.speed);
  for (let i = 0; i < 180; i++) sortie.step({ thrust: -1 });
  const reversing = sortie.state().pilots[0];
  assert.ok(reversing.vz < 0);
  assert.ok(Math.abs(-reversing.vz - .55 * reversing.speedLimit) < 1e-8);
});

function atCap(extra = {}) {
  const sortie = session(), pilot = sortie.world.pilots.get('captain');
  pilot.x = -1000; // clear of the giant asteroid on the old x=2000 lane
  for (let i = 0; i < 180; i++) sortie.step({ thrust: 1, power: 'engines', ...extra });
  return { sortie, pilot };
}

test('thrust at the cap bends the path at constant speed and never raises speed', () => {
  for (const flightAssist of [true, false]) {
    for (const input of [{ strafe: 1 }, { lift: 1 }, { thrust: -1 }]) {
      const { sortie, pilot } = atCap({ flightAssist });
      const limit = pilot.speedLimit, heading = Math.atan2(pilot.vx, pilot.vz);
      for (let i = 0; i < 20; i++) {
        sortie.step({ ...input, flightAssist });
        assert.ok(pilot.speed <= limit + 1e-8, JSON.stringify(input));
      }
      if (input.thrust === -1) assert.ok(pilot.speed < limit - 1, 'reverse thrust slows');
      else assert.ok(Math.abs(Math.atan2(pilot.vx, pilot.vz) - heading) > .01 || Math.abs(pilot.vy) > .1, 'path bent ' + JSON.stringify(input));
    }
  }
});

test('diagonal thrust at the cap bends the heading while speed stays capped', () => {
  const { sortie, pilot } = atCap({ flightAssist: false });
  const limit = pilot.speedLimit, heading = Math.atan2(pilot.vx, pilot.vz);
  for (let i = 0; i < 30; i++) {
    sortie.step({ thrust: 1, strafe: 1, flightAssist: false });
    assert.ok(pilot.speed <= limit + 1e-8);
  }
  assert.ok(Math.abs(Math.atan2(pilot.vx, pilot.vz) - heading) > .05);
});

test('overspeed bleeds toward the limit within three time constants coasting in assist and drift', () => {
  for (const flightAssist of [true, false]) {
    const { sortie, pilot } = atCap({ flightAssist });
    const limit = pilot.speedLimit;
    // Give the long coast a clear lane away from the station, planet and asteroid field.
    Object.assign(pilot, { x: 3000, y: 5000, z: -6000, vx: 0, vy: 0, vz: limit * 1.5 });
    const start = limit * .5;
    for (let i = 0; i < Math.ceil(3 * speedGovernorSeconds * 30); i++) sortie.step({ flightAssist });
    assert.ok(pilot.speed - limit < start * .06, 'excess mostly gone ' + flightAssist);
    assert.ok(pilot.speed >= limit - 1e-8);
    for (let i = 0; i < 30 * 20; i++) sortie.step({ flightAssist });
    assert.ok(Math.abs(pilot.speed - limit) < 1e-8, 'settles at the limit');
  }
});

test('governor is rate limited rather than an instant clip', () => {
  const { sortie, pilot } = atCap();
  const limit = pilot.speedLimit;
  pilot.vz = limit * 2;
  sortie.step({});
  assert.ok(pilot.speed > limit * 1.9);
  assert.ok(pilot.speed < limit * 2);
});

test('held drift behaves like flight assist off for that tick only', () => {
  const run = (input) => {
    const sortie = session(), pilot = sortie.world.pilots.get('captain');
    pilot.x = 2000;
    Object.assign(pilot, { vx: 30, vz: 60 });
    for (let i = 0; i < 20; i++) sortie.step({ turn: 1, strafe: 1, ...input(i) });
    return { v: [pilot.vx, pilot.vy, pilot.vz], assist: pilot.flightAssist };
  };
  const off = run(() => ({ flightAssist: false }));
  const held = run(() => ({ flightAssist: true, drift: true }));
  assert.deepEqual(held.v, off.v);
  assert.equal(held.assist, true);
  const assisted = run(() => ({ flightAssist: true }));
  assert.notDeepEqual(assisted.v, off.v);
  const released = run(i => ({ flightAssist: true, drift: i < 10 }));
  assert.notDeepEqual(released.v, off.v);
  const sortie = session();
  assert.equal(sortie.state().pilots[0].driftHeld, false);
  sortie.step({ drift: true });
  assert.equal(sortie.state().pilots[0].driftHeld, true);
  sortie.step({});
  assert.equal(sortie.state().pilots[0].driftHeld, false);
});

test('thrustLimit reports speed-cap, overspeed, power or null', () => {
  const { sortie, pilot } = atCap();
  sortie.step({ thrust: 1, power: 'engines' });
  assert.equal(sortie.state().pilots[0].thrustLimit, 'speed-cap');
  sortie.step({ power: 'engines' });
  assert.equal(sortie.state().pilots[0].thrustLimit, null);
  pilot.vz = pilot.speedLimit * 1.3;
  sortie.step({});
  assert.equal(sortie.state().pilots[0].thrustLimit, 'overspeed');
  const fresh = session(), idle = fresh.world.pilots.get('captain');
  idle.x = 2000;
  fresh.step({ thrust: 1, power: 'engines' });
  assert.equal(fresh.state().pilots[0].thrustLimit, null);
  const weak = session(), low = weak.world.pilots.get('captain');
  low.x = 2000; low.allocation = { engines: .1, defenses: .45, weapons: .45 };
  low.power = 'manual'; low.manualPower = { ...low.allocation };
  weak.step({ thrust: 1 });
  assert.ok(low.enginePower < .25);
  assert.equal(weak.state().pilots[0].thrustLimit, 'power');
});

test('reverse reaches 55 percent of the powered forward limit across flight modes', () => {
  for (const mode of ['assisted','drift','strict']) {
    const sortie=session(),pilot=sortie.world.pilots.get('captain');
    pilot.x=2000;sortie.world.fullMomentum=mode==='strict';
    const flightAssist=mode!=='drift';
    for(let i=0;i<180;i++)sortie.step({thrust:-1,flightAssist,power:'engines'});
    assert.ok(Math.abs(-pilot.vz-.55*pilot.speedLimit)<1e-8,mode);
    const reached=pilot.vz;
    for(let i=0;i<30;i++)sortie.step({flightAssist});
    assert.ok(Math.abs(pilot.vz-reached)<1e-8,mode+' coasts after release');
  }
});

test('simultaneous reverse and strafe share the movement budget', () => {
  const sortie=session(),pilot=sortie.world.pilots.get('captain');pilot.x=2000;
  for(let i=0;i<180;i++)sortie.step({thrust:-1,strafe:1,flightAssist:false,power:'engines'});
  assert.ok(Math.abs(pilot.speed-.55*pilot.speedLimit)<1e-8);
  assert.ok(Math.abs(pilot.vx+pilot.vz)<1e-8);
  assert.ok(pilot.vx>0 && pilot.vz<0);
});

test('all configured drives reach higher cruise speeds and brake from full power', () => {
  const dt=1/30;
  for (const fit of flightLoadouts) {
    const world=createWorld();
    addPilot(world,'test',fit.hullId,fit.id);
    const pilot=world.pilots.get('test');
    pilot.powerSurge={channel:'engines',remaining:0,cooldown:1e6};// the drive alone, without the surge of a power change
    pilot.x=2000; pilot.y=5000; // Keep the longest capital-ship turns clear of the transfer gate.
    // Balanced power must leave headroom for the full-engine run below.
    const cruiseFloor=fit.fleetFit?0:133*1.25*1.25;
    assert.ok(pilot.speedLimit>0 && pilot.speedLimit>=cruiseFloor && pilot.speedLimit<fit.drive.driveSupportedSpeedMps,fit.id);
    let seq=0;
    function step(input) {
      setInput(world,'test',{...input,seq:seq++});
      tick(world,dt);
    }
    const driveTicks=Math.max(100,Math.ceil(2*fit.drive.driveSupportedSpeedMps/pilot.ratedAcceleration/dt));
    for (let i=0;i<driveTicks;i++) step({thrust:1,power:'engines'});
    assert.ok(Math.abs(pilot.speed-fit.drive.driveSupportedSpeedMps)<1e-8,fit.id);
    const speed=pilot.speed;
    for (let i=0;i<30;i++) step({turn:.5});
    assert.ok(Math.abs(pilot.speed-speed)<1e-8,fit.id);
    const brakingStart={x:pilot.x,y:pilot.y,z:pilot.z};
    const stoppingDistance=speed**2/(2*pilot.ratedAcceleration);
    for (let i=0;i<driveTicks;i++) step({brake:true});
    assert.equal(pilot.speed,0,fit.id);
    const travel=Math.hypot(pilot.x-brakingStart.x,pilot.y-brakingStart.y,pilot.z-brakingStart.z);
    assert.ok(Math.abs(travel-stoppingDistance)<=speed*dt,fit.id+' braking distance '+travel+' vs '+stoppingDistance);
  }
});

test('default assist carves 90 and 180 degree turns with cruise held after throttle release', () => {
  const sortie=session();
  const pilot=sortie.world.pilots.get('captain');
  pilot.x=2000;
  for (let i=0;i<20;i++) sortie.step({turn:1});
  assert.ok(pilot.yaw>.5);
  assert.equal(pilot.speed,0);
  pilot.yaw=0;
  for (let i=0;i<60;i++) sortie.step({thrust:1,power:'engines'});
  const cruise=pilot.speed;
  const turnPerStep=(.77+pilot.enginePower*.29)/30;
  for (let i=0;i<2;i++) {
    let remaining=Math.PI/2;
    while (remaining>1e-9) {
      const turn=Math.min(1,remaining/turnPerStep);
      sortie.step({turn});
      remaining-=turn*turnPerStep;
    }
    assert.ok(Math.abs(pilot.speed-cruise)<1e-8);
    const heading=Math.atan2(pilot.vx,pilot.vz);
    const slip=Math.atan2(Math.sin(pilot.yaw-heading),Math.cos(pilot.yaw-heading));
    assert.ok(slip>.08 && slip<.25,'the flight path follows within a modest turn angle');
  }
});

test('assisted cruise accepts side commands at its cap and settles after release', () => {
  const sortie=session();
  const pilot=sortie.world.pilots.get('captain');
  pilot.x=2000;
  for (let i=0;i<60;i++) sortie.step({thrust:1,power:'engines'});
  for (let i=0;i<12;i++) sortie.step({strafe:1,lift:-1});
  assert.ok(pilot.vx>20 && pilot.vy<-20 && pilot.vz>200);
  const lateralSpeed=Math.hypot(pilot.vx,pilot.vy), forwardSpeed=pilot.vz;
  for (let i=0;i<30;i++) sortie.step();
  const residual=Math.hypot(pilot.vx,pilot.vy)/lateralSpeed;
  assert.ok(residual>.04 && residual<.08,'cruise slip mostly settles in one second');
  assert.ok(Math.abs(pilot.vz-forwardSpeed)<1e-8);
});

test('reverse cruise follows the ship backwards and braking cannot add velocity', () => {
  const sortie=session();
  const pilot=sortie.world.pilots.get('captain');
  pilot.x=2000;
  for (let i=0;i<60;i++) sortie.step({thrust:-1,power:'engines'});
  const reversing=pilot.speed;
  for (let i=0;i<30;i++) sortie.step({turn:1});
  assert.ok(pilot.vx<0 && pilot.vz<0);
  assert.ok(Math.abs(pilot.speed-reversing)<1e-8);
  for (let i=0;i<60;i++) sortie.step({brake:true,turn:1,thrust:1});
  assert.equal(pilot.speed,0);
});

test('drift selection persists across omitted fields, focus resets and expired controls', () => {
  const sortie=session();
  const mode=()=>sortie.state().pilots[0].flightAssist;
  assert.equal(mode(),true);
  sortie.step({flightAssist:false});
  clearInput(sortie.world,'captain');
  for (let i=0;i<30;i++) tick(sortie.world,1/30);
  sortie.step();
  sortie.step({flightAssist:'true'});
  assert.equal(mode(),false);
  sortie.step({flightAssist:true});
  assert.equal(mode(),true);
});

test('ramped Meridian allocation and engine draw agree with the steady-state reference', () => {
  const sortie = session();
  const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6);
  for (const power of ['balanced', 'engines', 'weapons', 'balanced']) {
    for (let i = 0; i < 30; i++) {
      sortie.step({ power });
      const pilot = sortie.state().pilots[0];
      const reference = calculatePowerReference({
        ...meridian, allocation: pilot.allocation, normalizedThrustDemand: 0, dtSeconds: 1 / 30,
      });
      assert.equal(reference.ok, true);
      close(pilot.enginePower, reference.value.q);
      close(pilot.speedLimit, reference.value.supportedSpeedMps);
      close(pilot.engineDrawJ, reference.value.engineDrawJ);
    }
  }
  sortie.step({ thrust: 1, strafe: 1, lift: 1 });
  const pilot = sortie.state().pilots[0];
  const reference = calculatePowerReference({
    ...meridian, allocation: pilot.allocation, normalizedThrustDemand: 1, dtSeconds: 1 / 30,
  });
  close(pilot.speed, reference.value.fullAccelerationMps2 / 30);
  close(pilot.engineDrawJ, reference.value.engineDrawJ);
});

test('manual power taps stack before a tick and cannot overdraw either donor',()=>{
  const world=createWorld();
  addPilot(world,'pilot','Pilot');
  const pilot=world.pilots.get('pilot');
  for(let seq=1;seq<=12;seq++) setInput(world,'pilot',{seq,powerStep:'engines'});
  assert.deepEqual(pilot.manualPower,{engines:1,defenses:0,weapons:0});
  assert.equal(setInput(world,'pilot',{seq:12,powerStep:'defenses'}),false);
  setInput(world,'pilot',{seq:13,powerStep:'weapons'});
  for(let i=0;i<100;i++){
    tick(world,1/30);
    const shares=Object.values(pilot.allocation);
    assert.ok(shares.every(v=>v>=0 && v<=1));
    assert.ok(Math.abs(shares.reduce((a,b)=>a+b,0)-1)<1e-10);
  }
  assert.ok(Math.abs(pilot.allocation.weapons-.1)<1e-10);
  assert.equal(pilot.allocation.defenses,0);
  setInput(world,'pilot',{seq:14,power:'equal'});
  for(let i=0;i<100;i++) tick(world,1/30);
  for(const share of Object.values(pilot.allocation)) assert.ok(Math.abs(share-1/3)<1e-10);
  setInput(world,'pilot',{seq:15,powerStep:'defenses'});
  assert.ok(Math.abs(pilot.manualPower.defenses-(1/3+.1))<1e-10);
});

test('stale and expired controls cannot fire or steer, including after seat cleanup', () => {
  const sortie = session();
  const { world } = sortie;
  addPilot(world, 'visitor', 'Visitor');
  assert.equal(setInput(world, 'visitor', { seq: 0, thrust: 80, turn: Infinity, kinetic: true }), true);
  assert.equal(setInput(world, 'visitor', { seq: 0, turn: 1 }), false);
  for (let i = 0; i < 15; i++) tick(world, 1 / 30);
  const [, visitor] = sortie.state().pilots;
  assert.equal(visitor.throttle, 0);
  assert.equal(visitor.yaw, 0);
  assert.equal(visitor.ammo, 30);
  assert.equal(setInput(world, 'visitor', { seq: 1, kinetic: true }), true);
  clearInput(world, 'visitor');
  assert.equal(setInput(world, 'visitor', { seq: 1, kinetic: true }), false);
  for (let i = 0; i < 15; i++) tick(world, 1 / 30);
  assert.equal(sortie.state().pilots[1].ammo, 30);
  removePilot(world, 'visitor');
  assert.equal(setInput(world, 'visitor', { seq: 2, kinetic: true }), false);
  assert.equal(sortie.state().pilots.length, 1);
});

test('host momentum conserves travel and rotation until opposing pilots’ controls fire',()=>{
  const {world,step,state}=session();
  world.fullMomentum=true;
  const pilot=world.pilots.get('captain');
  Object.assign(pilot,{x:4000,vx:12,vy:8,vz:25});
  for(const axis of ['roll','turn','look']){
    const orientation=[pilot.yaw,pilot.pitch,pilot.roll];
    for(let i=0;i<15;i++)step({[axis]:1,flightAssist:true});
    const spin=[...pilot.spin];
    for(let i=0;i<25;i++)step({});
    assert.deepEqual([pilot.vx,pilot.vy,pilot.vz],[12,8,25]);
    assert.ok(pilot.spin.every((v,i)=>Math.abs(v-spin[i])<1e-9));
    assert.notDeepEqual([pilot.yaw,pilot.pitch,pilot.roll],orientation);
    for(let i=0;i<15;i++)step({[axis]:-1});
    assert.ok(Math.hypot(...(pilot.spin??[]))<1e-8);
  }
  step({thrust:-1});
  assert.ok(state().pilots[0].drivePlume<0);
  step({});
  assert.equal(state().pilots[0].drivePlume,0);
  world.fullMomentum=false;
  step({});
  assert.equal(pilot.fullMomentum,false);
});
