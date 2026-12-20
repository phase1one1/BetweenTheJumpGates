// Headless Edge frames of a planet shatter (packages/sim/body-strike.mjs, apps/client/body-strike-view.js) at 1280x720.
// Usage: node tools/validation/body-strike-edge.mjs <port> [outDir]   (builds the client into outDir/client)
// Stages the fx-staging-host `shatter` scenario, takes a burst over the strike (contact sheet), then views of the debris field that stays:
// from the gate lane (where 4.1's pilot is when Ventari dies), from inside the field and from far out.
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
import {planetBody} from '../../packages/sim/planet-flight.mjs';
const port = Number(process.argv[2]);
if (!port) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/body-strike-check');
const secrets = [], checks = createChecks(secrets), c = checks.check;
const root = await buildClient(join(outDir, 'client'));
const C = [planetBody.x, planetBody.y, planetBody.z], R = planetBody.radius;
const from = (dir, distance) => { const n = Math.hypot(...dir); return C.map((v, i) => Math.round(v + dir[i] / n * distance)); };
const views = {
  'final-gate-lane': {at: [-150, 32, 3114], toward: C},
  'final-inside': {at: from([0.5, 0.3, -0.8], R * 0.7), toward: C},
  'final-far': {at: from([-0.5, 0.3, 0.8], R * 3.2), toward: C},
};
const frames = [];
let page, staging;
try {
  staging = await startStagingHost({script: 'tools/validation/fx-staging-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  page = await launchEdge({name: 'shatter', outDir, width: 1280, height: 720});
  secrets.push(...staging.secrets);
  c('joined', await joinAsPilot(page, staging.url, 'Fx check', {focus: false}));
  await page.mouseClick(640, 560); await sleep(500);
  const r = await staging.command('stage', {scenario: 'shatter'});
  c('staged', r.outcome.ok, JSON.stringify(r.outcome));
  let s = null;
  for (let t = Date.now(); Date.now() - t < 25000 && !s; await sleep(250)) { const rep = await staging.command('report'); if (rep.state?.strikes === 1) s = rep.state; }
  c('strike started and flag set', !!s && s.flag === true, JSON.stringify(s));
  await page.shot('alert-charge');
  for (let i = 0; i < 16; i++) { const name = `shatter-${String(i).padStart(2, '0')}`; await page.shot(name); frames.push(name); await sleep(1100); }
  await sleep(4000);
  for (const [name, view] of Object.entries(views)) { await staging.command('look', view); await sleep(2500); await page.shot(name); }
  const stats = await page.js(`JSON.stringify(window.__b5Scene?.stats?.() ?? null)`).catch(() => 'null');
  c('no page errors', page.errors.length === 0, page.errors.slice(0, 2).join(' | '));
  writeFileSync(join(outDir, 'stats.json'), String(stats));
} catch (error) { c('script', false, String(error?.stack ?? error)); }
finally { try { await page?.close(); } finally { staging?.stop(); } }
const cells = frames.map((f) => `<figure><img src="${pathToFileURL(join(outDir, f + '.png')).href}"><figcaption>${f}</figcaption></figure>`).join('');
writeFileSync(join(outDir, 'sheet.html'), `<style>body{margin:0;background:#111;color:#ccc;font:12px sans-serif;display:grid;grid-template-columns:repeat(4,320px);grid-auto-rows:180px}figure{margin:0;position:relative}img{width:320px;height:180px;display:block}figcaption{position:absolute;left:4px;top:2px}</style>${cells}`);
const sheet = await launchEdge({name: 'sheet', outDir, width: 1280, height: 720});
await sheet.goto(pathToFileURL(join(outDir, 'sheet.html')).href); await sleep(1500); await sheet.shot('contact-sheet-shatter');
await checks.finish(sheet, 'results.json');
