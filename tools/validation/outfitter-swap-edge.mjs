// Headless Edge check: a Unique reactor is fitted and a spare reactor sits in the locker; Swap fits the spare and sends the Unique to the locker.
// Usage: node tools/validation/outfitter-swap-edge.mjs <basePort> [outDir]
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a base port.');
const outDir = resolve(process.argv[3] ?? '.tmp/outfitter-swap');
const secrets = [], checks = createChecks(secrets), c = checks.check;
let page, staging;
const state = async () => (await staging.command('where')).state;
const buttons = () => page.js(`JSON.stringify([...document.querySelectorAll('#eq-inspector-ship [data-action]')].map(b=>({action:b.dataset.action,outfit:b.dataset.outfit,text:b.textContent,disabled:b.disabled,title:b.title})))`).then(JSON.parse);
const fitting = () => page.js(`document.querySelector('[data-bar=fitting] .ship-bar-label')?.innerText??''`);
try {
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/outfitter-swap-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  page = await launchEdge({name: 'outfitter-swap', outDir, height: 1000});
  c('joined', await joinAsPilot(page, staging.url, 'Swap check', {settleMs: 1500, focus: false}));
  c('dock', await page.clickText('Request docking'));
  await page.waitFor(`[...document.querySelectorAll('button')].some(b=>b.offsetParent&&b.innerText.trim().startsWith('Outfitter'))`, 30000);
  const stocked = (await staging.command('stock')).outcome?.result; console.log(stocked);
  c('stocked, Unique reactor fitted', /reactor/.test(stocked ?? ''), stocked); await sleep(1500);
  c('open Outfitter', await page.clickText('Outfitter'));
  c('workspace', await page.waitForSelector('.outfitter-workspace', 20000)); await sleep(800);
  const massBefore = await fitting(); console.log('fitting before', massBefore);
  await page.click('[data-mount-slot=reactor]'); await sleep(900);
  let bs = await buttons(); console.log(JSON.stringify(bs));
  const unfit = bs.find(b => b.action === 'unfit' || b.action === 'store');
  c('Unfit is disabled on the core slot (it cannot be left empty)', unfit?.disabled === true, JSON.stringify(unfit));
  const swap = bs.find(b => b.action === 'swap' && /fusion|Fusion/.test(b.text)), swapSell = bs.find(b => b.action === 'swapSell'), swapStore = bs.find(b => b.action === 'swapDeposit');
  c('Swap for the spare core is offered and enabled', swap && !swap.disabled, JSON.stringify(swap));
  c('Swap and sell old / store old are offered', !!swapSell && !!swapStore, JSON.stringify([swapSell, swapStore]));
  await page.js(`document.querySelector('#eq-inspector-ship .oc-swap')?.scrollIntoView({block:'center'})`); await sleep(300);
  await page.shot('01-unique-reactor-swap-options');
  const before = await state();
  c('before: Unique reactor fitted, spare loose', before.mounts.reactor === 'core-unique' && before.items.includes('core-spare'), JSON.stringify(before.mounts));
  await page.js(`document.querySelector('#eq-inspector-ship [data-action=swap]').click()`); await sleep(600);
  const dialogText = await page.js(`document.querySelector('dialog.bonded-confirm')?.innerText??''`); console.log(dialogText);
  c('confirmation shows the fitted mass change and the locker', /Fitted mass/.test(dialogText) && /Ship locker/.test(dialogText), dialogText);
  await page.shot('02-swap-confirmation');
  c('confirm swap', await page.click('dialog.bonded-confirm button:last-of-type')); await sleep(2500);
  const after = await state();
  c('spare core is installed', after.mounts.reactor === 'core-spare', JSON.stringify(after.mounts));
  c('Unique core is now in the ship locker', after.items.includes('core-unique'), JSON.stringify(after.items));
  const massAfter = await fitting(); console.log('fitting after', massAfter);
  const num = text => (text.match(/[\d,]+(?:\.\d+)?/g) ?? []).map(n => Number(n.replace(/,/g, '')));
  c('fitted mass dropped by the net 45 kg (110 kg out, 65 kg in)', num(massBefore)[0] - num(massAfter)[0] === 45, massBefore + ' -> ' + massAfter);
  await page.click('[data-mount-slot=reactor]'); await sleep(900);
  await page.js(`document.querySelector('.ship-stage')?.scrollIntoView({block:'center'})`); await sleep(300);
  await page.shot('03-after-swap');
} catch (e) { c('script', false, e.stack ?? e.message); }
finally { staging?.stop(); await checks.finish(page, 'results.json'); }
