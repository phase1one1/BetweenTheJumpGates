// Headless Edge: the hyperspace experience the way a player flies it (owner 2026-12-05). The course is plotted on the real star chart
// and the gate autopilot jumps (no staging shortcut); on the lane the bot steers only by the HUD's own numbers (state.hyper: the beam
// bearing, the zone, the pull radius). Frames: the beam ride, a launched nav beacon, a site contact picked with V, then a flythrough of
// leaving the beam and finding it again (contact sheet). The sim-level scenarios are in apps/server/hyperspace-scenarios.test.mjs.
// Usage: node tools/validation/hyper-scenarios-edge.mjs <outDir> [port=3870]   (disposable staging host, never 2644)
import {launchEdge, createChecks, sleep} from './lib/edge.mjs';
import {buildClient, startStagingHost, joinAsPilot} from './lib/host.mjs';
import {BOT_HOOK, botOn, botInput, gameState} from './lib/bot.mjs';
import {plotFromChart} from './hyperspace-live-lib.mjs';
import {mkdirSync, writeFileSync} from 'node:fs';
import {resolve, join} from 'node:path';
import {pathToFileURL} from 'node:url';
const outDir = resolve(process.argv[2] ?? '.tmp/hyper-scenarios'), port = Number(process.argv[3] ?? 3870);
mkdirSync(outDir, {recursive: true});
const checks = createChecks(), notes = {track: []}, sheet = [];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), rad = Math.PI / 180;
let host, page;
const hyper = async () => (await gameState(page))?.hyper ?? null;
const steer = (b, thrust = 1) => ({turn: clamp(b.azimuth * rad * 2.6, -1, 1), look: clamp(b.elevation * rad * 3, -1, 1), thrust: Math.hypot(b.azimuth, b.elevation) < 15 ? thrust : .2});
// Fly with decide(h) -> input | null (null ends), for up to ms; one frame every frameEvery ms into the sheet.
async function fly(label, decide, ms, frameEvery = 0) {
  await botOn(page, true);
  let seq = Math.floor(Date.now() % 1e9), last = 0, n = 0;
  for (const t0 = Date.now(); Date.now() - t0 < ms;) {
    const h = await hyper(); if (!h) return 'left hyperspace';
    const input = decide(h); if (!input) return 'done';
    await botInput(page, {seq: ++seq, ...input});
    if (Date.now() - last > 2000) { last = Date.now(); notes.track.push({label, s: Math.round((Date.now() - t0) / 1000), zone: h.zone?.id, offM: h.beamDistanceM, bearing: h.beamBearing && [h.beamBearing.azimuth, h.beamBearing.elevation], along: h.vel?.z}); }
    if (frameEvery && Date.now() - (fly.shotAt ?? 0) > frameEvery) { fly.shotAt = Date.now(); const name = 'fly-' + label + '-' + String(++n).padStart(2, '0'); await page.shot(name); sheet.push(name); }
    await sleep(80);
  }
  return 'timeout';
}
try {
  const root = await buildClient(resolve(outDir, 'client'));
  host = await startStagingHost({script: 'tools/validation/hyper-phase-b-host.mjs', port, staticRoot: root, controlDir: resolve(outDir, 'control')});
  page = await launchEdge({name: 'hyper-scenarios', outDir, width: 1280, height: 720, hooks: [BOT_HOOK]});
  checks.check('joined', await joinAsPilot(page, host.url, 'Scenario'));
  await sleep(1500);
  console.log('prep', JSON.stringify((await host.command('prep', {ambush: 'none', launcher: true, beacons: 5})).outcome));
  // 1. The star chart and the gate autopilot, as a player does it.
  const chosen = await plotFromChart(page, 4); console.log('course', chosen?.course);
  checks.check('course plotted on the star chart', !!chosen);
  const t0 = Date.now();
  let inLane = false;
  notes.staging = [];
  while (!inLane && Date.now() - t0 < 180000) {
    inLane = await page.waitFor(`globalThis.b5LastState?.hyper?.state==='lane'`, 10000);
    if (!inLane) { const s = (await host.command('stage')).outcome?.result; notes.staging.push({s: Math.round((Date.now() - t0) / 1000), ...s, notice: await page.js(`document.querySelector('#transitNotice')?.textContent||''`)}); console.log('stage', JSON.stringify(notes.staging.at(-1))); }
  }
  notes.secondsToLane = Math.round((Date.now() - t0) / 1000);
  checks.check('the gate autopilot flew to the gate and jumped into hyperspace', inLane, notes.secondsToLane + ' s');
  if (!inLane) { notes.lastMessage = await page.js(`globalThis.b5LastState?.pilots?.find(p=>p.account)?.jumpMessage`); throw new Error('no lane: ' + notes.lastMessage); }
  await sleep(3000); await page.shot('a-beam-ride');
  // 2. A nav beacon with the real key.
  await page.tap('Equal', 150); await sleep(1500);
  const b = await hyper(); notes.beacon = b?.nav && {placed: b.nav.placed, carried: b.nav.carried};
  checks.check('= launched a nav beacon', b?.nav?.placed === 1, JSON.stringify(notes.beacon));
  await page.shot('b-beacon-launched');
  // 3. Leave the beam: turn until the beam is abeam on the left and hold full thrust out to about 6 km (Fading).
  const out = await fly('out', (h) => {
    if (h.beamDistanceM > 6000) return null;
    const b = h.beamBearing; return steer({azimuth: b.azimuth + 100, elevation: b.elevation});
  }, 150000, 4500);
  const far = await hyper(); notes.far = {result: out, zone: far?.zone?.id, offM: far?.beamDistanceM, sites: far?.sites?.length};
  checks.check('left the beam into Fading', far?.zone?.id === 'fading', JSON.stringify(notes.far));
  await botInput(page, {brake: true}); await sleep(800);
  await page.shot('c-fading-chevron');
  // A site contact, if one is in sensor range: pick it with V (the nav target) for the site marker frame.
  if (far?.sites?.length) { await botOn(page, false); await page.tap('KeyV', 120); await sleep(1500); await page.shot('d-site-picked'); await botOn(page, true); }
  // 4. Back by the HUD cue alone; let go inside the pull radius.
  let letGo = 0;
  const back = await fly('back', (h) => {
    if (h.beamDistanceM < (h.pull?.radiusM ?? 400)) { letGo ||= Date.now(); return Date.now() - letGo > 6000 ? null : {}; }
    return steer(h.zone?.id === 'lost' || h.zone?.id === 'edge' ? h.lastKnown : h.beamBearing);
  }, 180000, 4500);
  const home = await hyper(); notes.home = {result: back, offM: home?.beamDistanceM, along: home?.vel?.z, cruise: home?.cruiseMps};
  checks.check('found the beam by the HUD cue and the pull took the ship', back === 'done' && home?.beamDistanceM < 60, JSON.stringify(notes.home));
  await page.shot('e-back-on-beam'); sheet.push('e-back-on-beam');
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { checks.check('script', false, String(error?.stack ?? error)); }
finally {
  writeFileSync(join(outDir, 'notes.json'), JSON.stringify(notes, null, 1));
  if (sheet.length) {
    const pick = sheet.length > 8 ? sheet.filter((_, i) => i % Math.ceil(sheet.length / 8) === 0 || i === sheet.length - 1).slice(-8) : sheet;
    const cells = pick.map((f) => `<figure><img src="${pathToFileURL(join(outDir, f + '.png')).href}"><figcaption>${f}</figcaption></figure>`).join('');
    writeFileSync(join(outDir, 'sheet.html'), `<style>body{margin:0;background:#111;color:#ccc;font:14px sans-serif;display:grid;grid-template-columns:repeat(4,480px);grid-auto-rows:270px}figure{margin:0;position:relative}img{width:480px;height:270px;display:block}figcaption{position:absolute;left:6px;top:4px;background:#000a;padding:1px 5px}</style>${cells}`);
    try { const s = await launchEdge({name: 'sheet', outDir, width: 1920, height: 540}); await s.goto(pathToFileURL(join(outDir, 'sheet.html')).href); await sleep(1500); await s.shot('contact-sheet'); await s.close?.(); } catch (e) { console.log('sheet failed', String(e)); }
  }
  await host?.stop();
  await checks.finish(page, 'results.json').catch(() => {});
}
