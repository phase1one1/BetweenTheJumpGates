import test from 'node:test';
import assert from 'node:assert/strict';
import {createMenuSim, createMenuView, chooseMenuSystem, isHostileRow, sitesForPort, MENU_FALLBACK_SYSTEM} from './home-view.mjs';
import {createShotPlanner, readableShips, shipSpan} from './home-shots.mjs';
import {cameraClear, shotPose, MENU_FOV} from './home-framing.mjs';
import {hostileNavy} from '../../packages/sim/npc-captains.mjs';
import {snapshot} from '../../packages/sim/flight.mjs';
import {trafficContacts, trafficSnapshot} from '../../packages/sim/flight-traffic.mjs';
import {createFlightMotion} from './flight-motion.mjs';

// One real region for the whole file: all 36 systems, ticked once for five simulated minutes at 10 steps a second.
const sim = createMenuSim();
sim.select(null);
const region = sim.region;
const views = new Map([...region.keys()].map(id => [id, createMenuView()]));
const seen = {raw: 0, hostileRaw: 0, kept: 0, shots: 0, targets: 0};
const bad = [];
const halfFov = Math.tan(MENU_FOV / 2);
// Every public system runs its own shots over the same filtered ships the menu would show.
const runs = new Map([...region].filter(([, world]) => !world.privatePort).map(([id, world]) => [id, {planner: createShotPlanner({systemId: id, sites: world.sites, hullId: 'vorchan'}), filter: createMenuView(), shots: new Map(), looks: 0, readable: 0}]));
for (let t = 0; t < 300; t += 0.1) {
  sim.step(0.1);
  for (const [id, run] of runs) if (run.planner.due(t)) {
    const ships = run.filter.keep(trafficSnapshot(region.get(id)));
    run.planner.observe(t, ships);
    const shown = run.planner.view(t);
    if (!shown) continue;
    run.shots.set(shown.shot.id, shown.shot); run.looks++;
    run.readable += readableShips(shotPose(shown.shot, shown.age, halfFov, 16 / 9), ships.map(ship => ({...ship, span: shipSpan(ship.hullId)})), run.planner.set).length;
  }
  if (Math.round(t * 10) % 20 !== 0) continue;
  for (const [id, world] of region) {
    const raw = snapshot(world);
    const view = views.get(id).build(raw, {systemId: id});
    seen.shots += raw.shots.length; seen.targets += raw.targets.length;
    const oracle = new Map(trafficContacts(world).map(craft => [craft.id, craft]));
    for (const ship of raw.traffic) {
      seen.raw++;
      const craft = oracle.get(ship.id);
      if (isHostileRow(ship) || craft?.aggressor || hostileNavy(world, craft ?? {})) seen.hostileRaw++;
    }
    for (const ship of view.traffic) {
      seen.kept++;
      const craft = oracle.get(ship.id) ?? {};
      if (ship.kind === 'raider' || ['outlaw', 'shadow', 'raider'].includes(ship.faction) || ship.aggressor || ship.hostileNavy || craft.aggressor || hostileNavy(world, craft)) bad.push(id + ':' + ship.id);
    }
    for (const key of ['pilots', 'targets', 'shots', 'impacts']) if (view[key].length) bad.push(id + ' has ' + key);
    assert.equal(view.traffic.some(ship => world.raiders?.some(r => r.id === ship.id)), false, id + ' shows a raider');
  }
}

test('every public system for five simulated minutes shows no hostile ship, target, shot or impact', () => {
  assert.deepEqual(bad, []);
  assert.ok(seen.kept > 0 && seen.raw >= seen.kept);
});

test('the sweep really met hostile ships and drones that the filter then removed', () => {
  assert.ok(seen.hostileRaw > 0 || seen.targets > 0, 'no hostile or target ever appeared, so the filter was not exercised');
});

test('a ship dropped once stays dropped', () => {
  const view = createMenuView();
  const ship = {id: 'a', kind: 'escort', faction: 'outlaw'};
  assert.equal(view.build({traffic: [ship]}, {}).traffic.length, 0);
  assert.equal(view.build({traffic: [{...ship, faction: 'civilian'}]}, {}).traffic.length, 0);
  view.reset();
  assert.equal(view.build({traffic: [{...ship, faction: 'civilian'}]}, {}).traffic.length, 1);
});

test('hostility rules: raiders, outlaw, shadow, hostile navy and aggressors are hostile; civilians, patrols and escorts are not', () => {
  for (const ship of [{kind: 'raider'}, {faction: 'outlaw'}, {faction: 'shadow'}, {faction: 'raider'}, {hostileNavy: true}, {aggressor: true}, {missionHostile: true}]) assert.equal(isHostileRow(ship), true, JSON.stringify(ship));
  for (const ship of [{kind: 'patrol', faction: 'earth'}, {kind: 'freighter', faction: 'civilian'}, {kind: 'escort', faction: 'centauri'}]) assert.equal(isHostileRow(ship), false, JSON.stringify(ship));
});

test('the pilot\'s own system shows when it is public and has ships or a port, else Babylon 5, and the answer does not change', () => {
  assert.equal(chooseMenuSystem({systemId: 'narn'}, () => true), 'narn');
  assert.equal(chooseMenuSystem({systemId: 'narn'}, () => false), MENU_FALLBACK_SYSTEM);
  for (const row of [null, undefined, {}, {systemId: 'nowhere'}, {systemId: 'estate_home_private'}, {systemId: 7}]) assert.equal(chooseMenuSystem(row, () => true), MENU_FALLBACK_SYSTEM);
  const pick = () => [...runs.keys()].map(id => sim.select({systemId: id}));
  const first = pick();
  assert.deepEqual(first, [...runs.keys()], 'every public system has something to show');
  assert.deepEqual(pick(), first);
});

test('changing pilot changes the system, with a clean filter, its own shot and the pilot\'s port first', () => {
  assert.equal(sim.select({id: 'p1', systemId: 'vesari_gate'}, {hullId: 'vorchan'}), 'vesari_gate');
  const frame = sim.frame();
  assert.equal(frame.systemId, 'vesari_gate');
  assert.ok(frame.sites.length > 0 && frame.systemProfile);
  assert.ok(Number.isFinite(frame.menuView.shot.centre.x) && frame.menuView.age >= 0, 'the first frame already has its shot');
  const port = frame.sites.find(site => site.kind === 'port' && !site.surface);
  assert.equal(sitesForPort(frame.sites, port?.id)[0], port);
  assert.equal(sim.select({id: 'p2', systemId: 'nowhere'}), MENU_FALLBACK_SYSTEM);
  assert.equal(sim.frame().systemId, MENU_FALLBACK_SYSTEM);
});

test('every public system runs through several shots, each clear of stations, gates and planets from start to end', () => {
  for (const [id, {shots}] of runs) {
    assert.ok(shots.size >= 5, id + ' had ' + shots.size + ' shots');
    for (const shot of shots.values()) for (let t = 0; t <= shot.seconds; t++) assert.ok(cameraClear(shotPose(shot, t, halfFov, 16 / 9).camera, id, region.get(id).sites), `${id} shot ${shot.id} at ${t} s`);
  }
});

test('Babylon 5, the owner\'s Vesari Gate and the busiest system keep several ships readable on average', () => {
  for (const id of ['epsilon', 'vesari_gate', 'centauri_prime']) { const run = runs.get(id); assert.ok(run.readable / run.looks >= 2, id + ' averages ' + (run.readable / run.looks).toFixed(1)); }
});

test('the page draws menu ships where the simulation flies them, also after a change of system', () => {
  const sim = createMenuSim(), motion = createFlightMotion(), gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  let now = 1000;
  sim.select(null);
  for (const row of [null, {id: 'p', systemId: 'vesari_gate'}]) {
    if (row) { sim.select(row); motion.reset(); } // scene.js resets the smoothing with the system
    const before = new Map(sim.frame().traffic.map(ship => [ship.id, ship]));
    let frame;
    for (let i = 0; i < 150; i++) { sim.step(1 / 30); now += 1000 / 30; frame = sim.frame(); motion.ingest(frame, null, now); motion.frame(now); }
    const flown = frame.traffic.filter(ship => before.has(ship.id) && gap(ship, before.get(ship.id)) > 20), poses = motion.frame(now);
    assert.ok(flown.length > 0, 'ships in flight in ' + frame.systemId);
    for (const ship of flown) {
      const drawn = poses.remote('traffic', ship.id);
      assert.ok(drawn && gap(drawn, ship) < 10, `${ship.id} in ${frame.systemId}`);
    }
  }
});
