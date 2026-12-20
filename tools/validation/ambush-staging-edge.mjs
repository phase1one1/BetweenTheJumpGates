// Headless Edge flythrough: an escort into epsilon. Undock, the ward at the gate, the real transit, arrival, then the raiders stage 4+ km out and close in.
// Usage: node tools/validation/ambush-staging-edge.mjs <port> [outDir]   (default outDir .tmp/ambush-staging; writes frames, contact-sheet.png, results.json)
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const port = Number(process.argv[2]);
if (!port) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/ambush-staging');
const secrets = [], checks = createChecks(secrets), c = checks.check, log = [];
let page, staging;
const report = async () => (await staging.command('report')).state;
try {
  page = await launchEdge({name: 'ambush', outDir, width: 1600, height: 900});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/ambush-staging-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  c('joined', await joinAsPilot(page, staging.url, 'Ambush check', {focus: false}));
  const staged = await staging.command('stage');
  c('staged the convoy to epsilon', staged.outcome.ok, JSON.stringify(staged.outcome));
  await sleep(2500); await page.shot('f1-docked');
  await page.click('#undock'); await sleep(2000); await page.shot('f2-undocked');
  await staging.command('atGate'); await sleep(2500); await page.shot('f3-at-gate');
  let s = null;
  for (let t = Date.now(); Date.now() - t < 30000; await sleep(500)) { s = await report(); if (s?.node === 'leg1') break; }
  c('the live loop ran the transit: node leg1, ward in epsilon', s?.node === 'leg1' && s.system === 'epsilon', JSON.stringify(s));
  await staging.command('arrive'); await sleep(1500); await page.shot('f4-arrived');
  s = await report(); log.push({arrival: s});
  const first = Math.min(...s.raiders.map(r => Math.min(r.toWard, r.toPilot)));
  c('raiders at least 3 km from both the ward and the pilot on arrival, already awake', first >= 3000 && s.raiders.every(r => r.awake), JSON.stringify(s.raiders));
  const arrivedAt = Date.now(), timeline = [], since = () => (Date.now() - arrivedAt) / 1000;
  await staging.command('fly');
  let closest = Infinity, reached = null, shot15 = false;
  for (; since() < 90; await sleep(500)) {
    s = await report(); closest = Math.min(closest, ...s.raiders.map(r => r.toWard));
    timeline.push([Math.round(since() * 10) / 10, closest]);
    if (!shot15 && since() >= 15) { shot15 = true; await page.shot('f5-flying-in'); }
    if (closest < 1200) { reached = since(); break; }// the flying bot shoots the raider down about 1.1 km out, so the run-in is timed to 1.2 km
  }
  await page.shot('f6-raiders-closing'); log.push({closing: s, reached, timeline});
  c('the first raider is within about 1 km of the ward 20-35 s after arrival', reached !== null && reached >= 20 && reached <= 35, String(reached));
  await staging.command('stop');
  c('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { c('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
const frames = ['f1-docked', 'f2-undocked', 'f3-at-gate', 'f4-arrived', 'f5-flying-in', 'f6-raiders-closing'];
const cells = frames.map(f => `<figure><img src="${pathToFileURL(join(outDir, f + '.png')).href}"><figcaption>${f}</figcaption></figure>`).join('');
writeFileSync(join(outDir, 'sheet.html'), `<style>body{margin:0;background:#111;color:#ccc;font:14px sans-serif;display:grid;grid-template-columns:repeat(3,640px);grid-auto-rows:360px}figure{margin:0;position:relative}img{width:640px;height:360px;display:block}figcaption{position:absolute;left:4px;top:2px;background:#000a;padding:1px 5px}</style>${cells}`);
const sheet = await launchEdge({name: 'sheet', outDir, width: 1920, height: 720});
await sheet.goto(pathToFileURL(join(outDir, 'sheet.html')).href); await sleep(1500); await sheet.shot('contact-sheet');
writeFileSync(join(outDir, 'notes.json'), JSON.stringify(log, null, 1));
await checks.finish(sheet, 'results.json');
