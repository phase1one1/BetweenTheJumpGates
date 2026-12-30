// Headless Edge frames of a planet's destruction (packages/sim/body-strike.mjs, apps/client/body-strike-view.js) at 1280x720.
// Usage: node tools/validation/body-strike-edge.mjs <port> [outDir] [only] [views]
//   Builds the client into outDir/client. `only`: a comma list of groups to take (eclipse, jump, charge, beam, fail, break, burst, field, live); all when absent. `views`: of burst, only these.
// Stages fx-staging-host scenarios. The ship and the strike's age are held still for each frame, so two builds can be compared picture by picture:
//   eclipse  the ship at points of its passage across the sun, from a transport on the lane, and against the sun from beside it
//   charge, beam, fail, break   ages of the strike from the lane, from beside the beam, along it, near the wound and from the night side
//   burst    the break itself, moment by moment, from the lane, the gate, the night side and near the wound (contact sheet)
//   field    the debris that stays, for a pilot who comes later: from the lane, from inside and from far out
//   live     the whole strike running, one frame a second (contact sheet)
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
import {createChecks, launchEdge, redact, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
import {planetBody} from '../../packages/sim/planet-flight.mjs';
import {systemStar} from '../../packages/sim/system-bodies.mjs';
import {BREAK} from '../../apps/client/shatter-plan.mjs';
const port = Number(process.argv[2]);
if (!port) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/body-strike-check');
const only = process.argv[4]?.split(','), wanted = (group) => !only || only.includes(group);
const secrets = [], checks = createChecks(secrets), c = checks.check;
const unit = (v) => v.map((x) => x / Math.hypot(...v)), add = (a, b, k = 1) => a.map((x, i) => Math.round(x + b[i] * k));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const C = [planetBody.x, planetBody.y, planetBody.z], R = planetBody.radius, SUN = unit(systemStar('kar_desh_belt').direction);
const headed = (d) => ({yaw: Math.atan2(d[0], d[2]), pitch: Math.asin(unit(d)[1])});
// 4.1's own places (content/missions/chapter4.mjs): the lane, the path across the sun and the firing station.
const STATION = [-1852, 2182, -1456], ARRIVE = [1723, 872, -3049], ROLL = 1.56, CHARGE = 10;
const AHEAD = .35; // a strike whose age is held still runs on this long in the view (body-strike-view.js)
const impact = unit(STATION.map((v, i) => v - C[i])), side = unit(cross([0, 1, 0], impact)), wound = add(C, impact, R), middle = add(C, impact, R * 1.42);
const lane = [3500, 740, 3250], stop = [7520, 723, 5743];
const VIEWS = {
  lane: {at: lane, toward: add(C, impact, R * 1.55)},
  gate: {at: [2098, 800, 2401], toward: add(C, impact, R * 1.35)},
  beside: {at: add(middle, side, 5200), toward: middle},
  near: {at: add(C, unit(add(impact.map((x) => x * 100), side, 62)), R * 1.32), toward: add(wound, impact, 300)},
  along: {at: add(add(C, impact, 7600), side, 750), toward: wound},
  night: {at: add(add(C, SUN, -11500), [0, 1, 0], 3000), toward: C},
};
const SHOTS = [
  ['charge', 'lane', -7], ['charge', 'lane', -1.2], ['charge', 'beside', -1.2],
  ['beam', 'lane', .15], ['beam', 'lane', 1.5], ['beam', 'beside', 2.5], ['beam', 'along', 2.5], ['beam', 'near', 2.5],
  ['fail', 'lane', 5], ['fail', 'night', 5], ['fail', 'near', 5.5], ['fail', 'lane', 6.7],
  ['break', 'lane', 7.6], ['break', 'lane', 9], ['break', 'gate', 10], ['break', 'lane', 12], ['break', 'night', 12], ['break', 'lane', 17],
];
for (const view of process.argv[5]?.split(',') ?? ['lane', 'gate', 'night', 'near']) for (const after of [-.2, .1, .4, 1, 2, 4, 8]) SHOTS.push(['burst', view, after]);
const FIELD = {'field-lane': VIEWS.lane, 'field-gate': VIEWS.gate, 'field-inside': {at: add(C, unit([.5, .3, -.8]), R * 1.02), toward: C}, 'field-far': {at: add(C, unit([-.5, .3, .8]), R * 3.2), toward: C}};
const sheets = {still: [], burst: [], live: [], jump: []}, root = await buildClient(join(outDir, 'client'));
let page, staging;
const cost = async () => JSON.parse(await page.js(`(async()=>{globalThis.b5RenderBench?.(true);await new Promise(r=>setTimeout(r,900));const out=globalThis.b5RenderBench?.(false),rows=Array.isArray(out)?out:out?.samples??[];const last=rows.at(-1);return JSON.stringify(last?{draws:last.draws,triangles:Math.round(last.indices/3),active:last.active,meshes:last.meshes}:null)})()`).catch(() => 'null'));
const stats = {};
async function shot(name, view, group = 'still') {
  if (view) { await staging.command('look', view); await sleep(1900); }
  await page.shot(name); sheets[group].push(name);
  if (group === 'still' || group === 'burst') stats[name] = await cost();
}
try {
  staging = await startStagingHost({script: 'tools/validation/fx-staging-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  page = await launchEdge({name: 'shatter', outDir, width: 1280, height: 720});
  secrets.push(...staging.secrets);
  c('joined', await joinAsPilot(page, staging.url, 'Fx check', {focus: false}));
  await page.mouseClick(640, 560); await sleep(500);
  // The flight display would hide the ship and the wound: only the picture and its own full-screen effects are left.
  await page.js(`document.head.append(Object.assign(document.createElement('style'),{textContent:'body>*:not(#space):not([aria-hidden=true]){opacity:0!important}'}))`);
  const stage = async (scenario, more = {}) => { const r = await staging.command('stage', {scenario, ...more}); c('staged ' + scenario, r.outcome.ok, JSON.stringify(r.outcome)); };
  if (wanted('eclipse')) {
    await stage('eclipse'); await sleep(9500);
    const way = STATION.map((v, i) => v - ARRIVE[i]), length = Math.hypot(...way), eye = {at: add(add(stop, unit(ARRIVE.map((v, i) => v - stop[i])), -260), [0, 1, 0], 70), toward: add(stop, SUN, 9000)};
    const old = process.env.B5_OLD_PATH && {at: [-7300, -800, -1900], yaw: .67, pitch: -.2};
    for (const [name, k] of [['eclipse-0-before', -1.05], ['eclipse-1-bow', -.42], ['eclipse-2-full', .1], ['eclipse-3-passing', .4], ['eclipse-4-after', .62]]) {
      await staging.command('pin', old ?? {at: add(ARRIVE, unit(way), length * k), ...headed(way), roll: ROLL});
      await shot(name, eye);
    }
    // The mission's own shot (content/missions/ch4-apotheosis.mjs, eclipseShot): the camera stands still, and the ship brakes across the sun.
    const seen = [341, 1419, -2223], from = unit([687, -94, 721]), mouth = [5939, -685, -4943], course = unit(ARRIVE.map((v, i) => v - mouth[i])), camera = {at: add(add(add(seen, from, 4000), from, -260), [0, 1, 0], -70), toward: add(seen, from, -9000)};
    for (const [name, gone] of [['eclipse-5-shot-begins', 2560], ['eclipse-6-shot', 3681], ['eclipse-7-shot-ends', 4860]]) {
      await staging.command('pin', {at: add(mouth, course, gone), ...headed(course), roll: ROLL});
      await shot(name, camera);
    }
  }
  if (wanted('jump')) {
    // Out of its own jump point and back into one: the hull cut at the mouth, the flash, the ship at rest.
    await stage('jump'); await staging.command('look', {at: [5600, 1500, 2200], toward: ARRIVE});
    const until = async (kind, age) => { for (let t = Date.now(); Date.now() - t < 60000; await sleep(120)) { const ship = (await staging.command('report')).state?.ships?.[0]; if (ship?.vortex === kind && ship.age >= age) return ship.age; } return null; };
    for (const [kind, ages] of [['arrive', [1.6, 5, 7.5, 13.2]], ['depart', [2.6, 8, 11, 12.6]]]) for (const age of ages) {
      const at = await until(kind, age); c(`jump ${kind} ${age}`, at !== null, String(at)); await shot(`jump-${kind}-${String(age).padStart(4, '0')}`, null, 'jump');
    }
  }
  if (['charge', 'beam', 'fail', 'break', 'burst', 'field', 'live'].some(wanted)) {
    await stage('shatter', {at: STATION, faces: C, charge: CHARGE});
    let s = null;
    for (let t = Date.now(); Date.now() - t < 25000 && !s; await sleep(250)) { const rep = await staging.command('report'); if (rep.state?.strikes === 1) s = rep.state; }
    c('strike started and flag set', !!s && s.flag === true, JSON.stringify(s));
    await staging.command('pin', {at: STATION, ...headed(impact.map((x) => -x)), roll: ROLL});
    if (wanted('live')) {
      await staging.command('age', {seconds: 0}); await staging.command('look', VIEWS.lane); await sleep(2500); await staging.command('age', {});
      const begun = Date.now();
      while (Date.now() - begun < 34000) { const t = ((Date.now() - begun) / 1000).toFixed(1); await shot(`live-${t.padStart(4, '0')}`, null, 'live'); await sleep(650); }
    }
    if (wanted('burst')) { await staging.command('age', {seconds: CHARGE + 5}); await staging.command('look', VIEWS.lane); await sleep(16000); } // the first frames after joining are still loading
    for (const [group, view, after] of SHOTS) if (wanted(group)) {
      await staging.command('age', {seconds: CHARGE + after + (group === 'burst' ? BREAK - AHEAD : 0)}); await shot(`${group}-${view}-${after >= 0 ? '+' : ''}${after}`, VIEWS[view], group === 'burst' ? 'burst' : 'still');
    }
    if (wanted('field')) {
      await staging.command('end'); await sleep(1500);
      for (const [name, view] of Object.entries(FIELD)) await shot(name, view);
    }
  }
  c('no page errors', page.errors.length === 0, page.errors.slice(0, 2).join(' | '));
  writeFileSync(join(outDir, 'page-errors.txt'), [...new Set(page.errors.map((e) => redact(e, secrets)))].slice(0, 60).join('\n---\n'));
  writeFileSync(join(outDir, 'stats.json'), JSON.stringify(stats, null, 1));
} catch (error) { c('script', false, String(error?.stack ?? error)); }
finally { try { await page?.close(); } finally { staging?.stop(); } }
const sheet = await launchEdge({name: 'sheet', outDir, width: 1280, height: 180 * Math.max(4, ...Object.values(sheets).map((names) => Math.ceil(names.length / 4)))});
for (const [group, names] of Object.entries(sheets)) if (names.length) {
  const cells = names.map((f) => `<figure><img src="${pathToFileURL(join(outDir, f + '.png')).href}"><figcaption>${f}</figcaption></figure>`).join('');
  writeFileSync(join(outDir, group + '.html'), `<style>body{margin:0;background:#111;color:#ccc;font:12px sans-serif;display:grid;grid-template-columns:repeat(4,320px);grid-auto-rows:180px}figure{margin:0;position:relative}img{width:320px;height:180px;display:block}figcaption{position:absolute;left:4px;top:2px;background:#0009}</style>${cells}`);
  await sheet.goto(pathToFileURL(join(outDir, group + '.html')).href); await sleep(1500); await sheet.shot('contact-sheet-' + group);
}
await checks.finish(sheet, 'results.json');
