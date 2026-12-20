// Flythrough evidence for 4.1's transport climb (ward pacing): the three cooperative transports climb the Ventari lift lane and jump about
// 45 s apart, and a transport that has jumped is no longer drawn in the gate. Headless Edge at 1280x720, frames every 10 s over the hold.
// Usage: node tools/validation/apotheosis-lane-edge.mjs <port> [outDir]
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const port = Number(process.argv[2]);
if (!port) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/apotheosis-lane');
const secrets = [], checks = createChecks(secrets), c = checks.check;
const root = await buildClient(join(outDir, 'client'));
// Beside the lane near the gate, nose down the lane toward the farthest transport (content/missions/chapter4.mjs karGate, karTangent).
const gate = [-150, 32, 3114], tangent = [0.866, 0, 0.499];
const at = gate.map((v, i) => Math.round(v + tangent[i] * 600 + [0, 450, 0][i] + [-0.499, 0, 0.866][i] * 700));
const toward = gate.map((v, i) => Math.round(v + tangent[i] * 3500));
const frames = [], log = [];
let page, staging;
try {
  staging = await startStagingHost({script: 'tools/validation/apotheosis-lane-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  page = await launchEdge({name: 'lane', outDir, width: 1280, height: 720});
  secrets.push(...staging.secrets);
  c('joined', await joinAsPilot(page, staging.url, 'Lane check', {focus: true}));
  const s = await staging.command('setup');
  c('accepted 4.1', s.outcome.ok, JSON.stringify(s.outcome));
  let state = s.state;
  for (let i = 0; i < 30 && state?.node !== 'gate'; i++) { await staging.command('advance'); await sleep(900); state = (await staging.command('report')).state; }
  c('reached the gate node', state?.node === 'gate', JSON.stringify(state));
  await staging.command('watch', {at, toward});
  for (let i = 0; i < 15; i++) {
    const r = await staging.command('report'); log.push(r.state);
    const name = `lane-${String(i).padStart(2, '0')}`; await page.shot(name); frames.push({name, t: r.state?.elapsed, node: r.state?.node});
    await sleep(10000);
  }
  const final = log.at(-1);
  const through = log.map((row) => row?.ships?.filter((ship) => ship.through).length ?? 0);
  c('transports jump one after another, not together', through.some((n) => n === 1) && through.some((n) => n === 2), JSON.stringify(through));
  c('no transport waits at the gate', !log.some((row) => row?.ships?.some((ship) => /Waiting/.test(ship.status ?? ''))), '');
  c('no page errors', page.errors.length === 0, page.errors.slice(0, 2).join(' | '));
  writeFileSync(join(outDir, 'lane-log.json'), JSON.stringify(log, null, 1));
  void final;
} catch (error) { c('script', false, String(error?.stack ?? error)); }
finally { try { await page?.close(); } finally { staging?.stop(); } }
const cells = frames.slice(0, 16).map((f) => `<figure><img src="${pathToFileURL(join(outDir, f.name + '.png')).href}"><figcaption>${f.node} ${f.t}s</figcaption></figure>`).join('');
writeFileSync(join(outDir, 'sheet.html'), `<style>body{margin:0;background:#111;color:#fff;font:13px sans-serif;display:grid;grid-template-columns:repeat(4,320px);grid-auto-rows:180px}figure{margin:0;position:relative}img{width:320px;height:180px;display:block}figcaption{position:absolute;left:4px;bottom:2px;background:#000a;padding:1px 4px}</style>${cells}`);
const sheet = await launchEdge({name: 'sheet', outDir, width: 1280, height: 720});
await sheet.goto(pathToFileURL(join(outDir, 'sheet.html')).href); await sleep(1500); await sheet.shot('contact-sheet-lane');
await checks.finish(sheet, 'results.json');
