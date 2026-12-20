// Headless Edge flythrough of the real ch2-coming-of-shadows 'escort' node at Narn: the pilot carries the bug-report state (attackedFactions
// narn, leftover Drazi contractSide); the Narn navy must leave the pilot alone and engage the raiders. Frames + contact sheet + notes.json.
// Usage: node tools/validation/mission-side-flythrough-edge.mjs <port> [outDir]    (builds the client into outDir/client)
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const port = Number(process.argv[2]);
if (!port) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/mission-side-flythrough');
const secrets = [], checks = createChecks(secrets), c = checks.check, log = [];
const root = await buildClient(join(outDir, 'client'));
const page = await launchEdge({name: 'side', outDir, width: 1920, height: 1080});
const staging = await startStagingHost({script: 'tools/validation/mission-side-flythrough-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
secrets.push(...staging.secrets);
const report = async () => (await staging.command('report')).state;
const frames = [];
try {
  c('joined', await joinAsPilot(page, staging.url, 'Side check', {focus: false}));
  const r = await staging.command('stage');
  c('staged at the escort node', r.outcome.ok, JSON.stringify(r.outcome));
  await sleep(1500); await page.shot('f1-start'); frames.push('f1-start'); log.push({f1: await report()});
  await staging.command('fly');
  let pilotTargeted = false, navyEngaged = false, last = null;
  for (let i = 1; i <= 70; i++) {
    await sleep(1000); const s = await report(); last = s;
    if (s.navy.some((n) => n.aggressor && n.aggressor === s.pilot?.id)) pilotTargeted = true;
    if (s.navy.some((n) => n.target && s.raiders.length)) navyEngaged = true;
    if ([3, 8, 14, 22, 32].includes(i)) { const name = 'f' + (frames.length + 1) + '-t' + i; await page.shot(name); frames.push(name); log.push({[name]: s}); }
    if (s.node !== 'escort') break;
  }
  log.push({end: last});
  c('no Narn ship ever targeted the pilot', !pilotTargeted);
  c('Narn ships took the raiders as targets', navyEngaged, JSON.stringify(last?.navy));
  c('the pilot was never marked (stray hits forgiven) and carries the mission side', !last.pilot.marked?.narn || last.pilot.side === 'narn', JSON.stringify(last.pilot));
  c('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { c('script', false, String(error?.stack ?? error)); }
await staging.command('stop').catch(() => {}); staging.stop(); await page.close?.();
const cells = frames.map((f) => `<figure><img src="${pathToFileURL(join(outDir, f + '.png')).href}"><figcaption>${f}</figcaption></figure>`).join('');
writeFileSync(join(outDir, 'sheet.html'), `<style>body{margin:0;background:#111;color:#ccc;font:14px sans-serif;display:grid;grid-template-columns:repeat(3,640px);grid-auto-rows:360px}figure{margin:0;position:relative}img{width:640px;height:360px;display:block}figcaption{position:absolute;left:6px;top:4px;background:#000a;padding:2px 6px}</style>${cells}`);
const sheet = await launchEdge({name: 'sheet', outDir, width: 1920, height: 720});
await sheet.goto(pathToFileURL(join(outDir, 'sheet.html')).href); await sleep(1500); await sheet.shot('contact-sheet');
writeFileSync(join(outDir, 'notes.json'), JSON.stringify(log, null, 1));
await checks.finish(sheet, 'results.json');
