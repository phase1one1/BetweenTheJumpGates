// Headless Edge check: installed state is by exact item id (fitted Unique squad + loose regular squad), "Unfit and sell" works, a Test-mode item sells for 0.
// Usage: node tools/validation/outfitter-installed-edge.mjs <basePort> [outDir]
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a base port.');
const outDir = resolve(process.argv[3] ?? '.tmp/outfitter-installed');
const secrets = [], checks = createChecks(secrets), c = checks.check;
let page, staging;
const tiles = () => page.js(`JSON.stringify([...document.querySelectorAll('#outfitter-owned-panel [data-source=ship] .eq-tile')].map(t=>({id:t.dataset.itemId,name:t.querySelector('.eq-tile-name')?.textContent,installed:t.dataset.installed==='true',badge:t.querySelector('.eq-tile-badge')?.textContent,value:t.querySelector('.eq-tile-value')?.textContent})))`).then(JSON.parse);
const buttons = () => page.js(`JSON.stringify([...document.querySelectorAll('.eq-inspector [data-action]')].filter(b=>b.offsetParent).map(b=>({action:b.dataset.action,text:b.textContent,disabled:b.disabled})))`).then(JSON.parse);
const state = async () => (await staging.command('where')).state;
const select = async (id) => { await page.click(`#outfitter-owned-panel [data-source=ship] .eq-tile[data-item-id="${id}"]`); await sleep(600); };
try {
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/outfitter-installed-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  page = await launchEdge({name: 'outfitter-installed', outDir, width: 1280, height: 720});
  c('joined', await joinAsPilot(page, staging.url, 'Installed check', {settleMs: 1500, focus: false}));
  c('dock', await page.clickText('Request docking'));
  await page.waitFor(`[...document.querySelectorAll('button')].some(b=>b.offsetParent&&b.innerText.trim().startsWith('Outfitter'))`, 30000);
  const stocked = (await staging.command('stock')).outcome?.result; console.log(stocked);
  c('stocked, Unique squad fitted', /marines/.test(stocked ?? ''), stocked); await sleep(1500);
  c('open Outfitter', await page.clickText('Outfitter'));
  c('workspace', await page.waitForSelector('.outfitter-workspace', 20000)); await sleep(800);
  await page.js(`[...document.querySelectorAll('.outfitter-source-tabs [role=tab]')].find(b=>b.innerText.trim().startsWith('Ship locker'))?.click()`); await sleep(600);
  let list = await tiles(); console.log(JSON.stringify(list));
  const uniq = list.find(t => t.id === 'squad-unique'), reg = list.find(t => t.id === 'squad-regular');
  c('fitted Unique hidden from the locker', !uniq);
  c('squad fitted to a parked ship is hidden from the Ship locker', !list.some(t => t.id === 'squad-parked'), JSON.stringify(list.map(t => t.id)));
  c('loose regular squad NOT shown as Fitted', reg && reg.installed === false && reg.badge !== 'Fitted' && /Sell/.test(reg.value ?? ''), JSON.stringify(reg));
  await select('squad-regular');
  let bs = await buttons(); console.log(JSON.stringify(bs));
  c('regular squad: Sell enabled', bs.some(b => b.action === 'sell' && !b.disabled), JSON.stringify(bs));
  await page.js(`document.querySelector('#eq-inspector-ship')?.scrollIntoView({block:'center'})`); await sleep(300);
  await page.shot('01-regular-squad-sellable');
  await page.click('[data-mount-slot="marines"]'); await sleep(600);
  c('the slot list starts on the fitted Unique',await page.js(`(()=>{const row=document.querySelector('[data-source=slot] .eq-row');return row?.dataset.itemId==='squad-unique'&&row.dataset.installed==='true'&&row.getAttribute('aria-pressed')==='true';})()`));
  c('the loose squad is listed below it',await page.js(`!!document.querySelector('[data-source=slot] .eq-row[data-item-id="squad-regular"]')`));
  bs = await buttons(); console.log(JSON.stringify(bs));
  c('fitted Unique: Unfit and sell / store offered', bs.some(b => b.action === 'unfitSell' && !b.disabled) && bs.some(b => b.action === 'unfitDeposit' && !b.disabled), JSON.stringify(bs));
  c('fitted Unique: no disabled plain Store/Sell buttons', !bs.some(b => (b.action === 'sell' || b.action === 'deposit') && b.disabled), JSON.stringify(bs));
  await page.js(`document.querySelector('#eq-inspector-slot')?.scrollIntoView({block:'center'})`); await sleep(300);
  await page.shot('02-fitted-unique-unfit-and-sell');
  const before = await state(), sellText = bs.find(b => b.action === 'unfitSell')?.text;
  await page.js(`document.querySelector('#eq-inspector-slot [data-action=unfitSell]').click()`); await sleep(2000);
  c('no Unfit and sell confirmation', await page.js(`!document.querySelector('dialog.bonded-confirm[open]')`));
  const after = await state();
  c('Unique unfitted and sold: gone, slot empty, credits up', !after.items.includes('squad-unique') && !after.mounts.marines && after.credits > before.credits, sellText + ' ' + before.credits + ' -> ' + after.credits);
  c('loose regular squad kept', after.items.includes('squad-regular'));
  // Test-mode item: sells for 0
  await page.click('[data-action=all-equipment]'); await sleep(500);
  list = await tiles(); const testTile = list.find(t => t.id === 'plate-test');
  c('Test item listed, no sale value', /No sale value/.test(testTile?.value ?? ''), JSON.stringify(testTile));
  await select('plate-test'); bs = await buttons();
  c('Test item can be scrapped', bs.some(b => b.action === 'sell' && b.text === 'Scrap' && !b.disabled), JSON.stringify(bs));
  const b2 = await state();
  await page.shot('03-test-item-sell');
  await page.js(`document.querySelector('#eq-inspector-ship [data-action=sell]').click()`); await sleep(2000);
  c('no zero-credit sale confirmation', await page.js(`!document.querySelector('dialog.bonded-confirm[open]')`));
  const a2 = await state();
  c('Test item sold for 0 cr', !a2.items.includes('plate-test') && a2.credits === b2.credits && a2.items.includes('plate-bought'), b2.credits + ' -> ' + a2.credits);
} catch (e) { c('script', false, e.stack ?? e.message); }
finally { staging?.stop(); await checks.finish(page, 'results.json'); }
