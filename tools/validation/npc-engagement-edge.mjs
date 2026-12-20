// Headless Edge flythrough of NPC engagement on a real generated intercept contract: undock, the marked raiders close and make attack
// runs, one is wounded and breaks off for the jumpgate. Usage: node tools/validation/npc-engagement-edge.mjs <port> [outDir]  (port..port+9 used)
// Writes numbered frames, contact-sheet.png and results.json (invites redacted).
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const port = Number(process.argv[2]);
if (!port) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/npc-engagement');
const secrets = [], checks = createChecks(secrets), c = checks.check, notes = [];
const root = await buildClient(join(outDir, 'client'));
const page = await launchEdge({name: 'f', outDir, width: 1600, height: 900});
const staging = await startStagingHost({script: 'tools/validation/npc-engagement-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
secrets.push(...staging.secrets);
const frames = [];
const snap = async (name) => { await page.shot(name); frames.push(name); const s = (await staging.command('report')).state; notes.push({name, ...s}); return s; };
try {
  c('joined', await joinAsPilot(page, staging.url, 'Engage check', {focus: false}));
  const r = await staging.command('stage');
  c('contract staged', r.outcome.ok, JSON.stringify(r.outcome));
  await sleep(1500); await snap('1-docked');
  await page.click('#undock'); await sleep(1500); await snap('2-undocked');
  await staging.command('fly');
  let first = null, wounded = false;
  for (let i = 0; i < 70; i++) {
    await sleep(2000);
    const s = (await staging.command('report')).state;
    const near = s?.ships?.some((x) => !x.destroyed && Math.hypot(x.x - s.pilot.x, x.z - s.pilot.z) < 2500);
    if (near && !first) { first = s; await snap('3-raiders-close'); await sleep(2500); await snap('4-attack-runs'); await sleep(2500); await snap('5-attack-runs-later'); }
    if (first && !wounded) { await staging.command('wound'); wounded = true; await sleep(1500); await snap('6-wounded-breaks-off'); await sleep(4000); await snap('7-fleeing'); await sleep(4000); await snap('8-fleeing-later'); }
    if (s?.stage && s.stage !== 'active') break;
  }
  const end = (await staging.command('report')).state;
  c('raiders closed and fought', !!first, JSON.stringify(first?.ships));
  const fled = notes.filter((n) => n.ships?.some((x) => x.fleeing));
  c('the wounded leader broke off', fled.length > 0, JSON.stringify(fled[0]?.ships));
  c('a marked ship ended escaped or destroyed', end?.ships?.some((x) => x.escaped || x.destroyed), JSON.stringify(end));
  await snap('9-end');
  c('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { c('script', false, String(error?.stack ?? error)); }
await staging.command('stop').catch(() => {}); staging.stop();
const cells = frames.map((f) => `<figure><img src="${pathToFileURL(join(outDir, f + '.png')).href}"><figcaption>${f}</figcaption></figure>`).join('');
writeFileSync(join(outDir, 'sheet.html'), `<style>body{margin:0;background:#111;color:#ccc;font:14px sans-serif;display:grid;grid-template-columns:repeat(3,640px);grid-auto-rows:360px}figure{margin:0;position:relative}img{width:640px;height:360px;display:block}figcaption{position:absolute;left:4px;top:2px;background:#000a;padding:1px 5px}</style>${cells}`);
await page.close?.();
const sheet = await launchEdge({name: 'sheet', outDir, width: 1920, height: 1100});
await sheet.goto(pathToFileURL(join(outDir, 'sheet.html')).href); await sleep(1500); await sheet.shot('contact-sheet');
writeFileSync(join(outDir, 'notes.json'), JSON.stringify(notes, null, 1));
await checks.finish(sheet, 'results.json');
