// Headless Edge: a capital ship destroyed through the real destroyShip path; frame sequence + contact sheet (owner 2026-12-03).
// Usage: node tools/validation/cap-explosion-edge.mjs <port> <label> [outDir] [hull]   (frames at kill+0..12 s; 3 s warning then detonation)
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const base = Number(process.argv[2]), label = process.argv[3] ?? 'run';
if (!base) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[4] ?? '.tmp/cap-explosion'), hull = process.argv[5] ?? 'octurion';
const secrets = [], checks = createChecks(secrets), c = checks.check;
const marks = [0, 1.5, 2.9, 3.3, 3.8, 4.5, 6, 8, 11];
let page, staging, sheet;
try {
  const root = await buildClient(join(outDir, 'client-' + label));
  staging = await startStagingHost({script: 'tools/validation/cap-explosion-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control-' + label)});
  secrets.push(...staging.secrets);
  page = await launchEdge({name: 'cap-' + label, outDir, width: 1280, height: 720});
  c('joined', await joinAsPilot(page, staging.url, 'Cap check', {focus: true}));
  c('staged', (await staging.command('stage', {hull})).outcome.ok);
  for (let i = 0; i < 40; i++) { await sleep(500); const s = (await staging.command('report')).state; if (s?.hull) break; }
  await staging.command('face', {yaw: 0.35});
  await sleep(2500); await page.shot(label + '-before');
  const t0 = Date.now(); await staging.command('kill');
  const names = [], real = [];
  for (const m of marks) {
    const wait = t0 + m * 1000 - Date.now(); if (wait > 0) await sleep(wait);
    const name = `${label}-${String(m).replace('.', '_')}s`; await page.shot(name); names.push(name); real.push(((Date.now() - t0) / 1000).toFixed(1));
  }
  writeFileSync(join(outDir, label + '-frames.json'), JSON.stringify({names, real}));
  c('no page errors', page.errors.length === 0, page.errors.slice(0, 2).join(' | '));
  const cells = names.map((f, i) => `<figure><img src="${pathToFileURL(join(outDir, f + '.png')).href}"><figcaption>${label} +${real[i]}s</figcaption></figure>`).join('');
  writeFileSync(join(outDir, label + '-sheet.html'), `<style>body{margin:0;background:#111;color:#ff0;font:14px sans-serif;display:grid;grid-template-columns:repeat(3,426px);grid-auto-rows:240px}figure{margin:0;position:relative}img{width:426px;height:240px;display:block}figcaption{position:absolute;left:4px;top:2px}</style>${cells}`);
  sheet = await launchEdge({name: 'sheet-' + label, outDir, width: 1280, height: 720});
  await sheet.goto(pathToFileURL(join(outDir, label + '-sheet.html')).href); await sleep(1500); await sheet.shot('contact-sheet-' + label);
} catch (error) { c('script completed', false, String(error?.stack ?? error)); }
finally { try { await sheet?.close(); await page?.close(); } finally { staging?.stop(); } }
await checks.finish(page ?? sheet, label + '-results.json');
