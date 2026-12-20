import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addPilot, createWorld, setInput, snapshot, tick } from '../../packages/sim/flight.mjs';
import { createFlightMotion } from './flight-motion.mjs';

const dt = 1 / 30, ms = 1000 * dt;

function setup() {
  const world = createWorld();
  addPilot(world, 'me', 'Me');
  return {world, motion: createFlightMotion(), me: () => world.pilots.get('me')};
}
const speedOf = p => Math.hypot(p.vx, p.vy, p.vz);

test('prediction retains released overdrive speed like the room',()=>{
  const {world,motion,me}=setup(),pilot=me();
  Object.assign(pilot,{docked:false,x:3000,y:900,z:-6000});world.tradeRestricted=true;world.traffic=[];world.targets=[];
  for(let i=0;i<80;i++){pilot.capacitor=100;setInput(world,'me',{seq:i,thrust:1,overdrive:true});tick(world,dt);}
  const base=snapshot(world),now=1000;motion.ingest(base,'me',now);
  const release={seq:81,thrust:1,overdrive:false};motion.input(release,now);setInput(world,'me',release);
  for(let i=0;i<6;i++)tick(world,dt);
  const predicted=motion.frame(now+200).local;
  assert.ok(Math.abs(speedOf(predicted)-speedOf(pilot))<1,'prediction matches released speed');
  assert.equal(predicted.overdrive,false);assert.ok(predicted.overdriveHold>0);
  const actual=snapshot(world).pilots.find(p=>p.id==='me');assert.ok(actual.overdriveHold>0);assert.equal(actual.overdriveSpool,true);
});

test('prediction retains speed when Shift and forward thrust are released together',()=>{
  const {world,motion,me}=setup(),pilot=me();
  Object.assign(pilot,{docked:false,x:3000,y:900,z:-6000});world.tradeRestricted=true;world.traffic=[];world.targets=[];
  for(let i=0;i<80;i++){pilot.capacitor=100;setInput(world,'me',{seq:i,thrust:1,overdrive:true});tick(world,dt);}
  const now=1000;motion.ingest(snapshot(world),'me',now);
  const release={seq:81,thrust:0,overdrive:false};motion.input(release,now);setInput(world,'me',release);
  for(let i=0;i<6;i++)tick(world,dt);
  const predicted=motion.frame(now+200).local;
  assert.ok(predicted.overdriveHold>0);
  assert.ok(Math.abs(speedOf(predicted)-speedOf(pilot))<1);
});

for(const [name,input] of [['braking',{thrust:1,overdrive:true,brake:true}],['release forward thrust',{thrust:0,overdrive:true}]]){
  test(`prediction stops boosted motion on ${name}`,()=>{
    const {world,motion,me}=setup(),pilot=me();
    Object.assign(pilot,{docked:false,x:3000,y:900,z:-6000});world.tradeRestricted=true;world.traffic=[];world.targets=[];
    for(let i=0;i<80;i++){pilot.capacitor=100;setInput(world,'me',{seq:i,thrust:1,overdrive:true});tick(world,dt);}
    const now=1000;motion.ingest(snapshot(world),'me',now);
    const change={seq:81,...input};motion.input(change,now);setInput(world,'me',change);
    for(let i=0;i<6;i++)tick(world,dt);
    const predicted=motion.frame(now+200).local;
    assert.equal(predicted.overdrive,false);
    assert.ok(Math.abs(speedOf(predicted)-speedOf(pilot))<1,`${speedOf(predicted)} vs ${speedOf(pilot)}`);
  });
}

test('prediction respects an already used release hold in the snapshot',()=>{
  const {world,motion,me}=setup(),pilot=me();
  Object.assign(pilot,{docked:false,x:3000,y:900,z:-6000});world.tradeRestricted=true;world.traffic=[];world.targets=[];
  for(let i=0;i<80;i++){pilot.capacitor=100;setInput(world,'me',{seq:i,thrust:1,overdrive:true});tick(world,dt);}
  setInput(world,'me',{seq:80,thrust:1});tick(world,dt);
  setInput(world,'me',{seq:81,thrust:1,overdrive:true});tick(world,dt);
  assert.equal(snapshot(world).pilots[0].overdriveHoldUsed,true);
  const now=1000;motion.ingest(snapshot(world),'me',now);
  const release={seq:82,thrust:1};motion.input(release,now);setInput(world,'me',release);
  for(let i=0;i<6;i++)tick(world,dt);
  const predicted=motion.frame(now+200).local;
  assert.ok(Math.abs(predicted.overdriveHold-pilot.overdriveHold)<.04);
  assert.ok(Math.abs(speedOf(predicted)-speedOf(pilot))<1);
});

test('a tap shorter than a tick is predicted for a whole tick, matching the server', () => {
  const {world, motion, me} = setup();
  const now = 1000;
  motion.ingest(snapshot(world), 'me', now);
  const press = {seq: 0, thrust: 1}, release = {seq: 1, thrust: 0};
  motion.input(press, now + 5); setInput(world, 'me', press);
  motion.input(release, now + 12); setInput(world, 'me', release);
  tick(world, dt);
  const server = speedOf(me());
  assert.ok(server > 0.1);
  const predicted = motion.frame(now + 200).local;
  assert.ok(Math.abs(speedOf(predicted) - server) / server < 0.02, 'prediction played a different impulse than the server');
});

for (const hz of [30, 60, 120]) {
  test(`prediction tracks the server through a burst with ${hz} Hz input and 30 Hz snapshots`, () => {
    const {world, motion, me} = setup();
    let now = 1000, seq = 0;
    motion.ingest(snapshot(world), 'me', now);
    const perTick = hz / 30;
    for (let i = 0; i < 30; i++) {
      for (let k = 0; k < perTick; k++) {
        const intent = {seq: seq++, thrust: i < 15 ? 1 : 0};
        motion.input(intent, now + k * ms / perTick);
        setInput(world, 'me', intent);
      }
      now += ms;
      tick(world, dt);
      motion.ingest(snapshot(world), 'me', now + 40);
    }
    const predicted = motion.frame(now + 40).local;
    assert.ok(speedOf(me()) > 5);
    assert.ok(Math.abs(speedOf(predicted) - speedOf(me())) < 0.1 * speedOf(me()),
      `predicted ${speedOf(predicted)} server ${speedOf(me())}`);
  });
}

test('velocity eases to the authoritative value when the snapshot disagrees', () => {
  const {world, motion} = setup();
  let now = 1000;
  motion.ingest(snapshot(world), 'me', now);
  const intent = {seq: 0, thrust: 1};
  motion.input(intent, now);
  setInput(world, 'me', intent);
  for (let i = 0; i < 6; i++) tick(world, dt);
  const stop = {seq: 1, thrust: 0};
  motion.input(stop, now + 200);
  setInput(world, 'me', stop);
  tick(world, dt);
  now += 233;
  const snap = snapshot(world);
  motion.ingest({...snap, tick: 6}, 'me', now);
  const agreed = motion.frame(now).local;
  // The server then reports a velocity the client did not predict (an impact).
  const bumped = snapshot(world);
  const mine = bumped.pilots.find(p => p.id === 'me');
  mine.vz -= 40; mine.speed = Math.max(0, mine.speed - 40);
  const target = mine.vz;
  now += 33;
  const before = motion.frame(now).local;
  motion.ingest({...bumped, tick: 7}, 'me', now);
  const justAfter = motion.frame(now).local;
  assert.ok(Math.abs(justAfter.vz - before.vz) < 1, `velocity snapped by ${justAfter.vz - before.vz}`);
  const later = motion.frame(now + 400).local;
  assert.ok(Math.abs(later.vz - target) < Math.abs(before.vz - target) * 0.2 + 1,
    `velocity ${later.vz} did not approach ${target} from ${before.vz}`);
  assert.ok(agreed);
});
