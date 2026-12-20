// Headless Edge flythrough: a real convoy contract. Undock, fly to the freighter and escort it to the gate with no teleport, the freighter holds at
// the gate mouth, the pilot jumps, both show the vortex, and the freighter emerges beside the pilot.
// Usage: node tools/validation/gate-crossing-edge.mjs <port> [outDir]   (default outDir .tmp/gate-crossing; writes frames, contact-sheet.png, results.json)
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const port = Number(process.argv[2]);
if (!port) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/gate-crossing');
const secrets = [], checks = createChecks(secrets), c = checks.check, log = [];
let page, staging;
const report = async () => (await staging.command('report')).state;
try {
  page = await launchEdge({name: 'gatecross', outDir, width: 1600, height: 900});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/gate-crossing-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  c('joined', await joinAsPilot(page, staging.url, 'Gate check', {focus: false}));
  const staged = await staging.command('stage');
  c('staged the convoy', staged.outcome.ok, JSON.stringify(staged.outcome));
  await sleep(2500); await page.shot('f1-docked');
  await page.click('#undock'); await sleep(2000); await staging.command('fly'); await page.shot('f2-undocked');
  let s = null, shot = false;
  for (let t = Date.now(); Date.now() - t < 240000; await sleep(1000)) {
    s = await report();
    if (!shot && s?.ward?.speed > 5) { shot = true; await page.shot('f3-escorting'); }
    if (s?.ward?.state === 'gate' && s.gap < 1500) break;
  }
  log.push({atGate: s});
  c('the freighter holds at the gate mouth with the pilot beside it (no teleport)', s?.ward?.state === 'gate' && s.node === 'leg0', JSON.stringify(s));
  await page.shot('f4-holding-at-gate'); await sleep(8000);
  s = await report(); c('it keeps holding until the pilot jumps', s.node === 'leg0' && s.system === s.pilotSystem, JSON.stringify(s));
  await staging.command('jump');
  let sawRun = false, sawArrival = false, shotRun = false, shotArrive = false;
  for (let t = Date.now(); Date.now() - t < 60000; await sleep(120)) {
    s = await report();
    if (s?.ward?.run != null) { sawRun = true; if (!shotRun && s.ward.run > 1.6) { shotRun = true; await page.shot('f5-vortex-both'); } }
    if (s?.node === 'leg1' && s.pilot?.phase === 'arriving' && !shotArrive) { shotArrive = true; sawArrival = true; log.push({arrive: s}); await page.shot('f6-arrival'); }
    if (s?.node === 'leg1' && !s.pilot?.phase && s.gap != null) break;
  }
  log.push({end: s});
  c('the freighter ran into the vortex with the pilot', sawRun && shotRun);
  c('both are in the next system, the freighter beside the pilot', s?.node === 'leg1' && s.system === s.pilotSystem && s.gap < 400, JSON.stringify(s));
  c('the arrival was caught', sawArrival);
  await staging.command('stop');
  c('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { c('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
const frames = ['f1-docked', 'f2-undocked', 'f3-escorting', 'f4-holding-at-gate', 'f5-vortex-both', 'f6-arrival'];
const cells = frames.map(f => `<figure><img src="${pathToFileURL(join(outDir, f + '.png')).href}"><figcaption>${f}</figcaption></figure>`).join('');
writeFileSync(join(outDir, 'sheet.html'), `<style>body{margin:0;background:#111;color:#ccc;font:14px sans-serif;display:grid;grid-template-columns:repeat(3,640px);grid-auto-rows:360px}figure{margin:0;position:relative}img{width:640px;height:360px;display:block}figcaption{position:absolute;left:4px;top:2px;background:#000a;padding:1px 5px}</style>${cells}`);
const sheet = await launchEdge({name: 'sheet', outDir, width: 1920, height: 720});
await sheet.goto(pathToFileURL(join(outDir, 'sheet.html')).href); await sleep(1500); await sheet.shot('contact-sheet');
writeFileSync(join(outDir, 'notes.json'), JSON.stringify(log, null, 1));
await checks.finish(sheet, 'results.json');
