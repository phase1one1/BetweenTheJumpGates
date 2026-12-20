// Headless Edge check: the jump run aims at the funnel. Usage: node tools/validation/jump-aim-edge.mjs <port> <outDir>
// Frames: approach, charging, then three frames of the crossing; prints the nose-to-funnel angles each frame (from the sim report).
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const port = Number(process.argv[2]);
if (!port) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/jump-aim/run');
const secrets = [], checks = createChecks(secrets), c = checks.check, log = [];
let page, staging;
try {
  page = await launchEdge({name: 'jumpaim', outDir, width: 1280, height: 720});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/jump-aim-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  c('joined', await joinAsPilot(page, staging.url, 'Aim check', {focus: false}));
  await sleep(1500);
  await staging.command('stage');
  const wanted = [['f1-approach', s => s.staged && !s.phase], ['f2-charging', s => s.phase === 'charging' && s.elapsed > 0.05]];
  let i = 0;
  for (let t = Date.now(); Date.now() - t < 120000 && i < wanted.length; await sleep(60)) {
    const s = (await staging.command('report')).state;
    if (!s) continue;
    if (wanted[i][1](s)) { await page.shot(wanted[i][0]); log.push({frame: wanted[i][0], ...s}); i++; }
  }
  // The crossing lasts 2.2 s: shoot back to back and read the report after each frame.
  for (let k = 3; k <= 6; k++) { await page.shot('f' + k + '-run'); const s = (await staging.command('report')).state; log.push({frame: 'f' + k, ...s}); }
  c('all frames taken', i === wanted.length, String(i));
  c('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { c('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
writeFileSync(join(outDir, 'log.json'), JSON.stringify(log));
const frames = ['f1-approach', 'f2-charging', 'f3-run', 'f4-run', 'f5-run', 'f6-run'];
const cells = frames.map(f => `<figure><img src="${pathToFileURL(join(outDir, f + '.png')).href}"><figcaption>${f}</figcaption></figure>`).join('');
writeFileSync(join(outDir, 'sheet.html'), `<style>body{margin:0;background:#111;color:#ccc;font:14px sans-serif;display:grid;grid-template-columns:repeat(3,640px);grid-auto-rows:360px}figure{margin:0;position:relative}img{width:640px;height:360px;display:block}figcaption{position:absolute;left:4px;top:2px;background:#000a;padding:1px 5px}</style>${cells}`);
const sheet = await launchEdge({name: 'sheet', outDir, width: 1920, height: 720});
await sheet.goto(pathToFileURL(join(outDir, 'sheet.html')).href); await sleep(1500); await sheet.shot('contact-sheet');
await checks.finish(sheet, 'results.json');
