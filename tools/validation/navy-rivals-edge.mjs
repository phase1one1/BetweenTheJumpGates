// Headless Edge flythrough: in Ventari (year 2259, war on) a Narn G'Quan and a Centauri Vorchan, both ordinary traffic ships, close and trade fire.
// Usage: node tools/validation/navy-rivals-edge.mjs <port> [outDir]     (builds the client into outDir/client)
// Samples the gap and both hull fractions every 3 s, photographs frames, writes a contact sheet plus results.json (invite redacted).
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const port = Number(process.argv[2]);
if (!port) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/navy-rivals');
const secrets = [], checks = createChecks(secrets), c = checks.check;
let page, staging, sheet;
const samples = [], frames = [];
try {
  page = await launchEdge({name: 'navyrivals', outDir, width: 1600, height: 900});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/navy-rivals-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  c('joined', await joinAsPilot(page, staging.url, 'Rivals check', {settleMs: 2500}));
  const r = await staging.command('stage');
  c('staged', r.outcome.ok && r.outcome.result === 'staged', JSON.stringify(r.outcome));
  let shot = 0;
  for (let t = 0; t <= 40; t += 1) {
    const s = (await staging.command('report')).state;
    samples.push({t, ...s});
    if (t % 2 === 0 && shot < 8) { await page.shot('f' + shot + '-t' + t); frames.push('f' + shot + '-t' + t); shot++; }
    await sleep(500);
  }
  const last = samples.at(-1);
  c('both took each other as targets at some point', samples.some((s) => s.narnTarget === 'centauri-vorchan') && samples.some((s) => s.centauriTarget === 'narn-gquan'), JSON.stringify(samples.slice(0, 4)));
  c('both ships took damage', samples.some((s) => s.narn < 100) && samples.some((s) => s.centauri < 100), JSON.stringify(last));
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
