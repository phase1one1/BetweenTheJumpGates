// Headless Edge check: identical regular items stack in the Outfitter's Ship locker; Rare and Unique stay separate; Sell 1 and Sell all.
// Usage: node tools/validation/outfitter-stacks-edge.mjs <basePort> [outDir]    (uses basePort; staging host, client built into outDir)
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a base port.');
const outDir = resolve(process.argv[3] ?? '.tmp/outfitter-stacks');
const secrets = [], checks = createChecks(secrets), c = checks.check;
let page, staging;
const tiles = () => page.js(`JSON.stringify([...document.querySelectorAll('#outfitter-owned-panel [data-source=ship] .eq-tile')].map(t=>({id:t.dataset.itemId,name:t.querySelector('.eq-tile-name')?.textContent,rarity:t.dataset.rarity,detail:t.querySelector('.eq-tile-detail')?.textContent,value:t.querySelector('.eq-tile-value')?.textContent,badge:t.querySelector('.eq-tile-badge')?.textContent})))`).then(JSON.parse);
const serverItems = async () => (await staging.command('where')).state?.items;
const credits = async () => (await staging.command('where')).state?.credits;
try {
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/outfitter-stacks-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  page = await launchEdge({name: 'outfitter-stacks', outDir, width: 1280, height: 720});
  c('joined', await joinAsPilot(page, staging.url, 'Stack check', {settleMs: 1500, focus: false}));
  c('stocked', (await staging.command('stock')).outcome?.result === 'stocked'); await sleep(1500);
  c('dock', await page.clickText('Request docking'));
  await page.waitFor(`[...document.querySelectorAll('button')].some(b=>b.offsetParent&&b.innerText.trim().startsWith('Outfitter'))`, 30000);
  c('open Outfitter', await page.clickText('Outfitter'));
  c('workspace', await page.waitForSelector('.outfitter-workspace', 20000)); await sleep(800);
  await page.js(`[...document.querySelectorAll('.outfitter-source-tabs [role=tab]')].find(b=>b.innerText.trim().startsWith('Ship locker'))?.click()`); await sleep(600);
  let list = await tiles();
  console.log(JSON.stringify(list));
  const stack = list.find(t => /×2/.test(t.name ?? ''));
  c('one stacked card x2', !!stack && list.length === 3, JSON.stringify(list.map(t => t.name)));
  c('rare and unique are separate single cards', list.filter(t => t.rarity === 'rare').length === 1 && list.filter(t => t.rarity === 'unique').length === 1 && !list.some(t => t.rarity !== 'regular' && /×/.test(t.name)));
  await page.click(`#outfitter-owned-panel [data-source=ship] .eq-tile[data-item-id="${stack.id}"]`); await sleep(600);
  const buttons = () => page.js(`JSON.stringify([...document.querySelectorAll('#eq-inspector-ship [data-action]')].map(b=>({action:b.dataset.action,text:b.textContent,disabled:b.disabled})))`).then(JSON.parse);
  const bs = await buttons(); console.log(JSON.stringify(bs));
  c('Sell 1 and Sell all (2) offered', bs.some(b => /^Sell 1 /.test(b.text)) && bs.some(b => /^Sell all \(2\) /.test(b.text)));
  c('Store and Withdraw-style 1/all too', bs.some(b => /^Store 1 /.test(b.text)) && bs.some(b => /^Store all \(2\) /.test(b.text)));
  await page.js(`document.querySelector('#eq-inspector-ship')?.scrollIntoView({block:'center'})`); await sleep(300);
  await page.shot('01-locker-stack');
  const before = await credits();
  // Sell 1
  await page.js(`document.querySelector('#eq-inspector-ship [data-action=sell][data-count=one]').click()`); await sleep(1800);
  c('no Sell 1 confirmation', await page.js(`!document.querySelector('dialog.bonded-confirm[open]')`));
  list = await tiles();
  const after1 = await credits();
  c('Sell 1 leaves one plain card', !list.some(t => /×/.test(t.name ?? '')) && list.length === 3 && list[0].name === 'Courier vector drive' && (await serverItems())?.length === 3, JSON.stringify(await serverItems()));
  c('credits rose by the quote', after1 > before, before + ' -> ' + after1);
  await page.shot('02-after-sell-1');
  // Restock then Sell all
  await staging.command('stock'); await sleep(2000);
  list = await tiles();
  const stack2 = list.find(t => /×2/.test(t.name ?? ''));
  c('restocked stack back', !!stack2);
  await page.click(`#outfitter-owned-panel [data-source=ship] .eq-tile[data-item-id="${stack2.id}"]`); await sleep(500);
  const b2 = await credits();
  await page.js(`document.querySelector('#eq-inspector-ship [data-action=sell][data-count=all]').click()`); await sleep(1800);
  c('no Sell all confirmation', await page.js(`!document.querySelector('dialog.bonded-confirm[open]')`));
  list = await tiles(); const b3 = await credits();
  c('Sell all removed the stack', !list.some(t => /×2/.test(t.name ?? '')) && (await serverItems())?.length === 2 && !(await serverItems()).includes('stack-a'), JSON.stringify(await serverItems()));
  c('credits rose by two quotes', b3 - b2 === 2 * (after1 - before), (b3 - b2) + ' vs ' + 2 * (after1 - before));
  await page.shot('03-after-sell-all');
} catch (e) { c('script', false, e.stack ?? e.message); }
finally { staging?.stop(); await checks.finish(page, 'results.json'); }
