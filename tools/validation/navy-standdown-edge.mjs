// Headless Edge flythrough: an Earth patrol that acquired the pilot on sight because of the recent-attack mark breaks off after the mark is cleared.
// Usage: node tools/validation/navy-standdown-edge.mjs <port> [outDir]   (ports port..port+1)
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/navy-standdown');
const secrets = [], checks = createChecks(secrets), c = checks.check, log = [];
const root = await buildClient(join(outDir, 'client'));
const page = await launchEdge({name: 'run', outDir, width: 1280, height: 720});
const staging = await startStagingHost({script: 'tools/validation/navy-standdown-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control')});
secrets.push(...staging.secrets);
const frames = [];
const state = async () => (await staging.command('report')).state;
const snap = async (name) => { await page.shot(name); frames.push(name); const s = await state(); log.push({name, ...s}); return s; };
try {
  c('joined', await joinAsPilot(page, staging.url, 'Standdown', {focus: false}));
  const r = await staging.command('stage');
  c('staged', r.outcome.ok, JSON.stringify(r.outcome));
  let s = null;
  for (let i = 0; i < 40; i++) { await sleep(500); s = await state(); if (s?.aggressor) break; }
  c('patrol acquired the pilot on sight', Boolean(s?.aggressor), JSON.stringify(s));
  await snap('f1-acquired'); await sleep(2500); await snap('f2-chasing');
  await staging.command('clear');
  await sleep(500); await snap('f3-cleared');
  let broke = null;
  for (let i = 0; i < 20; i++) { await sleep(500); s = await state(); log.push({poll: i, ...s}); if (!s.aggressor) { broke = s; break; } }
  c('patrol broke off after the mark was cleared', Boolean(broke), JSON.stringify(broke ?? s));
  await snap('f4-broke-off'); await sleep(3000); await snap('f5-leaving'); await sleep(4000); await snap('f6-route'); await sleep(4000); const last = await snap('f7-later');
  c('stays off the pilot', !last.aggressor, JSON.stringify(last));
  c('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { c('script', false, String(error?.stack ?? error)); }
await staging.command('report').catch(() => {}); staging.stop(); await page.close?.();
const cells = frames.map((f) => `<figure><img src="${pathToFileURL(join(outDir, f + '.png')).href}"><figcaption>${f}</figcaption></figure>`).join('');
writeFileSync(join(outDir, 'sheet.html'), `<style>body{margin:0;background:#111;color:#ccc;font:14px sans-serif;display:grid;grid-template-columns:repeat(4,480px);grid-auto-rows:270px}figure{margin:0;position:relative}img{width:480px;height:270px;display:block}figcaption{position:absolute;left:4px;top:2px;background:#000a;padding:1px 5px}</style>${cells}`);
const sheet = await launchEdge({name: 'sheet', outDir, width: 1920, height: 560});
await sheet.goto(pathToFileURL(join(outDir, 'sheet.html')).href); await sleep(1500); await sheet.shot('contact-sheet');
writeFileSync(join(outDir, 'telemetry.json'), JSON.stringify(log, null, 1));
await checks.finish(sheet, 'results.json');
