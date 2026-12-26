// Headless Edge: the Outfitter card of The Long Night (Unique Anvil launcher) shows the new name, full damage over its whole range and the blast.
// Usage: node tools/validation/nuclear-outfitter-edge.mjs <port> [outDir]
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const base = Number(process.argv[2]);
const outDir = resolve(process.argv[3] ?? '.tmp/nuclear-outfitter');
const checks = createChecks(), c = checks.check;
let page, staging;
try {
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/nuclear-outfitter-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control')});
  page = await launchEdge({name: 'nuclear-outfitter', outDir, height: 1000});
  c('joined', await joinAsPilot(page, staging.url, 'Anvil card', {settleMs: 1500, focus: false}));
  c('stocked', (await staging.command('stock')).outcome?.result === 'stocked'); await sleep(1500);
  c('dock', await page.clickText('Request docking'));
  await page.waitFor(`[...document.querySelectorAll('button')].some(b=>b.offsetParent&&b.innerText.trim().startsWith('Outfitter'))`, 30000);
  c('open Outfitter', await page.clickText('Outfitter'));
  c('workspace', await page.waitForSelector('.outfitter-workspace', 20000)); await sleep(800);
  await page.js(`[...document.querySelectorAll('.outfitter-source-tabs [role=tab]')].find(b=>b.innerText.trim().startsWith('Ship locker'))?.click()`); await sleep(600);
  const unique = await page.js(`document.querySelector('#outfitter-owned-panel [data-source=ship] .eq-tile[data-item-id="anvil-unique"]')?.dataset.itemId ?? null`);
  await page.click(`#outfitter-owned-panel [data-source=ship] .eq-tile[data-item-id="${unique ?? 'anvil-unique'}"]`); await sleep(800);
  await page.js(`document.querySelector('#eq-inspector-ship')?.scrollIntoView({block:'center'})`); await sleep(400);
  const text = await page.js(`document.querySelector('#eq-inspector-ship')?.innerText ?? ''`);
  console.log(text);
  c('new name', /Anvil Nuclear Missile/.test(text) || /The Long Night/.test(text));
  c('full damage over whole range', /Full damage over its whole range/.test(text));
  c('no 1,740 m reach', !/1,740/.test(text));
  c('blast line', /Blast: full to 250 m, none at 500 m/.test(text));
  await page.shot('outfitter-card');
  c('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { c('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, 'results.json');
