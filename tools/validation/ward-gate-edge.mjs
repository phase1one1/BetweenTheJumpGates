// Flythrough: 1.2 Mind War's ferry flies to the New Harbor gate, holds on the axis, and crosses with the pilot (ward-gate-bounce fix).
// Usage: node tools/validation/ward-gate-edge.mjs <port> [outDir]   (desktop 1280x720)
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {BOT_HOOK, flyTo, botOn, sendMessage} from './lib/bot.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
import {chapterSteps} from './lib/chapter.mjs';
const base = Number(process.argv[2]); if (!base) throw new Error('Pass a port.');
const outDir = resolve(process.argv[3] ?? '.tmp/ward-gate');
const secrets = [], checks = createChecks(secrets); let page, staging;
try {
  page = await launchEdge({name: 'ward-gate', outDir, width: 1280, height: 720, hooks: [BOT_HOOK]});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/ward-gate-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control'), timeoutMs: 120000});
  secrets.push(...staging.secrets);
  const c = chapterSteps(page, staging, checks);
  checks.check('joined', await joinAsPilot(page, staging.url, 'Ward gate'));
  await staging.command('chapter', {resolved: ['ch1-firing-line'], year: 2258});
  await c.dock('new_harbor', 'harbor');
  await c.approach({missionId: 'ch1-mind-war', by: 'Iona Vale', approach: 'bar'});
  await c.accept('ch1-mind-war');
  await c.choose('fly');
  await c.choose('unregistered');
  await staging.command('clear');
  await page.clickText('Request departure'); await sleep(2500);
  const info = async () => (await staging.command('ferry'))?.outcome?.result;
  let log = [], shots = 0, t0 = Date.now(), holdSeen = false, lastShot = 0;
  while (Date.now() - t0 < 240000) {
    const f = await info(); if (!f || f.none) { await sleep(1000); continue; }
    log.push([Math.round((Date.now() - t0) / 1000), Math.round(f.x), Math.round(f.y), Math.round(f.z), Math.round(f.speed), f.yielded, f.atGate].join(' '));
    // follow the ferry: 260 m behind it
    await flyTo(page, () => ({x: f.x, y: f.y, z: f.z - 260, kind: 'beacon', radius: 120}), 1800);
    if (f.z > 1500 && shots === 0) { await botOn(page, false); await page.shot('01-en-route'); shots = 1; }
    if (f.arrived && f.atGate) { holdSeen = true; break; }
  }
  checks.check('the ferry reached its stop and holds at the gate', holdSeen, log.slice(-3).join(' | '));
  
  await botOn(page, false); await sleep(800);
  const hold = await info(); await page.shot('02-holding-behind');
  checks.check('lane never pushed the ferry', hold.yielded === 0, JSON.stringify(hold));
  // side-on frame: beside the lane at the holding ring's x, looking across the ferry at the gate; and one from behind the ferry
  await staging.command('at',{position:[900,80,2700],yaw:-Math.PI/2}); await sleep(1500); await page.shot('02b-side-of-gate');
  await staging.command('at',{position:[0,80,2150],yaw:0}); await sleep(1500); await page.shot('02c-axis-behind');
  await staging.command('at',{position:[-15,80,2480],yaw:0}); await sleep(1000);
  const routes = await page.js(`JSON.stringify([...document.querySelectorAll('#routeChoice option')].map(o=>o.value))`); log.push('routes '+routes);
  // look at the gate from the side: place via the pilot's own flight is costly, so a second frame from beside the axis
  await sendMessage(page, 'jumpRequest', {destination: 'wayfarer'}); await sleep(1500); log.push('msg '+await page.js(`globalThis.b5LastState?.jumpMessage??null`)+' stage '+await page.js(`JSON.stringify(globalThis.b5LastState?.pilots?.find(p=>p.account)?.gateStage??null)`));
  let jumped = false;
  for (let i = 0; i < 60 && !jumped; i++) { await sleep(1000); const f = await info(); const st = await page.js(`JSON.stringify(globalThis.b5LastState?.pilots?.find(p=>p.account)?.jump??null)`); if (i % 6 === 2 && i < 40) await page.shot('03-jump-' + i); if (f.node === 'crossing' || f.none) jumped = true; log.push('j ' + i + ' ' + JSON.stringify(f) + ' ' + st); }
  checks.check('the leg moved on to crossing with the pilot', jumped);
  await page.shot('04-after');
  console.log(log.join('\n'));
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, 'results.json');
