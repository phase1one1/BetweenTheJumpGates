// Headless Edge flythrough: a hostile Dag'Kar fires its 8 missiles from standoff, then (magazine empty) closes inside its 1.1 km turret range.
// Usage: node tools/validation/dagkar-closing-edge.mjs <port> [outDir]     (uses the port; builds the client into outDir/client)
// Samples the Dag'Kar's distance every 4 s, photographs 8 frames and writes a contact sheet plus results.json (invite redacted).
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const port = Number(process.argv[2]);
if (!port) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/dagkar-closing');
const secrets = [], checks = createChecks(secrets), c = checks.check;
let page, staging, sheet;
const samples = [], frames = [];
try {
  page = await launchEdge({name: 'dagkar', outDir, width: 1600, height: 900});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/dagkar-closing-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  c('joined', await joinAsPilot(page, staging.url, 'Closing check', {settleMs: 2500}));
  const r = await staging.command('stage');
  c('staged', r.outcome.ok && r.outcome.result === 'spawned', JSON.stringify(r.outcome));
  // Face the Dag'Kar: the pilot is placed with yaw 0 and the ship is spawned ahead (+z), so no turn is needed.
  let shot = 0;
  for (let t = 0; t <= 140; t += 4) {
    const s = (await staging.command('report')).state;
    samples.push({t, ...s});
    if (t % 18 === 0 && shot < 8) { await page.shot('f' + shot + '-t' + t); frames.push('f' + shot + '-t' + t); shot++; }
    if (s?.mainAmmo === 0 && s.dist < 1100 && t > 20) break;
    await sleep(4000);
  }
  const minWhileLoaded = Math.min(...samples.filter((s) => s.mainAmmo === null || s.mainAmmo > 0).map((s) => s.dist));
  const last = samples.at(-1);
  c('stood off while it had missiles (never inside 1.1 km before the magazine emptied)', minWhileLoaded > 1100, 'min ' + minWhileLoaded);
  c('magazine emptied', last.mainAmmo === 0, JSON.stringify(last));
  c('closed inside 1.1 km after emptying', last.dist < 1100, JSON.stringify(last));
  c('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { c('script completed', false, String(error?.stack ?? error)); }
finally { staging?.stop(); }
const cells = frames.map((f) => `<figure><img src="${pathToFileURL(join(outDir, f + '.png')).href}"><figcaption>${f}</figcaption></figure>`).join('');
writeFileSync(join(outDir, 'sheet.html'), `<style>body{margin:0;background:#111;color:#ccc;font:14px sans-serif;display:grid;grid-template-columns:repeat(4,480px);grid-auto-rows:270px}figure{margin:0;position:relative}img{width:480px;height:270px;display:block}figcaption{position:absolute;left:4px;top:2px;background:#000a;padding:1px 5px}</style>${cells}`);
sheet = await launchEdge({name: 'sheet', outDir, width: 1920, height: 540});
await sheet.goto(pathToFileURL(join(outDir, 'sheet.html')).href); await sleep(1500); await sheet.shot('contact-sheet');
writeFileSync(join(outDir, 'samples.json'), JSON.stringify(samples, null, 1));
await checks.finish(sheet, 'results.json');
await page?.close?.();
