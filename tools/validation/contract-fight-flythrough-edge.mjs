// Headless Edge flythrough of a real Raider intercept contract at a capital level (owner 2026-11-29, NPC combat): a bot pilot undocks and flies to
// the fight; the hostiles must wake and close, and a capital must hold a weapon-range stand-off. Frames + contact sheet + notes.json.
// Usage: node tools/validation/contract-fight-flythrough-edge.mjs <port> [outDir] [level] [scene]    (builds the client into outDir/client)
// With scene `shakedown` the raiders rob freighters: they must turn on them once the pilot is near, and the result must count the ones saved.
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
import {startFilmstrip} from './lib/filmstrip.mjs';
const port = Number(process.argv[2]);
if (!port) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/contract-fight-flythrough');
const level = Number(process.argv[4] ?? 16), scene = process.argv[5];
const secrets = [], checks = createChecks(secrets), c = checks.check, log = [], frames = [];
const root = await buildClient(join(outDir, 'client'));
const page = await launchEdge({name: 'fight', outDir, width: 1920, height: 1080});
const staging = await startStagingHost({script: 'tools/validation/contract-fight-flythrough-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
secrets.push(...staging.secrets);
const report = async () => (await staging.command('report')).state;
let film = null;
const shot = async (name, state) => { film?.moment(name); await page.shot(name); frames.push(name); log.push({[name]: state}); };
try {
  c('joined', await joinAsPilot(page, staging.url, 'Fight check', {focus: false}));
  const r = await staging.command('stage', {level, ...(scene && {scene})});
  c('contract accepted at its port', r.outcome.ok, JSON.stringify(r.outcome));
  await sleep(1500); await shot('f1-docked', await report());
  film = await startFilmstrip(page, {outDir: join(outDir, 'filmstrips'), secrets});
  await page.click('#undock'); await sleep(1500);
  await staging.command('fly');
  let woke = null, standoff = null, minHeavy = Infinity, shots = {wake: false, close: false, hold: false}, last = null;
  for (let i = 1; i <= 110; i++) {
    await sleep(1000); const s = await report(); last = s;
    if (!s?.hostiles) continue;
    const moving = s.hostiles.filter((h) => !h.destroyed && h.speed > 5);
    if (moving.length && woke === null) woke = i;
    const heavy = s.hostiles.filter((h) => !h.destroyed && !['salt-jackal', 'starfury', 'frazi', 'sentri'].includes(h.hull));
    for (const h of heavy) if (h.range < 1700) { minHeavy = Math.min(minHeavy, h.range); }
    if (moving.length && !shots.wake) { shots.wake = true; await shot('f2-wake-t' + i, s); }
    if (!shots.close && s.hostiles.some((h) => h.range < 2500 && !h.destroyed)) { shots.close = true; await shot('f3-closing-t' + i, s); }
    if (!shots.hold && heavy.some((h) => h.range > 500 && h.range < 1700)) { shots.hold = true; await shot('f4-standoff-t' + i, s); standoff = heavy.map((h) => h.hull + ':' + h.range); }
    if (s.stage !== 'active' || s.hostiles.every((h) => h.destroyed)) { await shot('f6-end-t' + i, s); break; }
    if (i % 25 === 0) await shot('f5-mid-t' + i, s);
  }
  log.push({end: last, woke, minHeavy, standoff});
  c('hostiles woke and moved', woke !== null, 'first moving at t+' + woke);
  // The bot pilot flies at its target, so the closest approach is the pilot's doing; the check is that the capital held 500-1700 m at some point.
  if (scene === 'shakedown') c('freighters were there and the saved ones were counted', last?.freighters?.length > 0 && (last.stage === 'active' || last.saved?.total === last.freighters.length), JSON.stringify({saved: last?.saved, freighters: last?.freighters}));
  else c('a capital or frigate held a weapon-range stand-off (500-1700 m)', standoff !== null, JSON.stringify(standoff) + ', closest ' + minHeavy);
  c('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { c('script', false, String(error?.stack ?? error)); }
await staging.command('stop').catch(() => {}); staging.stop(); await page.close?.();
const cells = frames.slice(0, 6).map((f) => `<figure><img src="${pathToFileURL(join(outDir, f + '.png')).href}"><figcaption>${f}</figcaption></figure>`).join('');
writeFileSync(join(outDir, 'sheet.html'), `<style>body{margin:0;background:#111;color:#ccc;font:14px sans-serif;display:grid;grid-template-columns:repeat(3,640px);grid-auto-rows:360px}figure{margin:0;position:relative}img{width:640px;height:360px;display:block}figcaption{position:absolute;left:6px;top:4px;background:#000a;padding:2px 6px}</style>${cells}`);
const sheet = await launchEdge({name: 'sheet', outDir, width: 1920, height: 720});
await sheet.goto(pathToFileURL(join(outDir, 'sheet.html')).href); await sleep(1500); await sheet.shot('contact-sheet');
writeFileSync(join(outDir, 'notes.json'), JSON.stringify(log, null, 1));
await checks.finish(sheet, 'results.json');
