// Headless Edge check: the shipyard shows the new hold sizes, and fitting Mass expansion changes the hold and the fitting numbers.
// Usage: node tools/validation/cargo-mass-edge.mjs <port> [outDir]      (starts its own temporary host, see tools/validation/lib/)
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {joinAsPilot, startPlayHost} from './lib/host.mjs';
const [portArg, outDir = 'docs/reviews/evidence/cargo-mass'] = process.argv.slice(2);
if (!portArg) throw new Error('Pass a port from your assigned range.');
const host = await startPlayHost({port: Number(portArg)});
const page = await launchEdge({name: 'cargo-mass', outDir, width: 1400, height: 1000});
const checks = createChecks(host.secrets);
const c = checks.check;
const state = (expr) => page.js(`(()=>{const p=globalThis.b5LastState?.pilots?.find(x=>x.account);return ${expr};})()`);
const tab = (name) => page.js(`(()=>{const b=[...document.querySelectorAll('.outfitter-source-tabs [role=tab]')].find(b=>b.innerText.trim()===${JSON.stringify(name)});if(b){b.click();return true;}return false;})()`);
const bars = () => page.js(`[...document.querySelectorAll('.ship-bar-label')].map(e=>e.textContent)`);
try {
  c('launched', await joinAsPilot(page, host.url, 'Cargo mass', {settleMs: 2000, focus: false}));
  await sleep(1500);
  c('dock', await page.clickText('Request docking'));
  await page.waitFor(`[...document.querySelectorAll('button')].some(b=>b.offsetParent&&b.innerText.trim().startsWith('Shipyard'))`, 30000);
  c('open Shipyard', await page.clickText('Shipyard'));
  c('shipyard grid', await page.waitForSelector('.shipyard-grid', 20000)); await sleep(800);
  const holds = {};
  const hulls = await page.js(`[...document.querySelectorAll('.shipyard-grid button')].map(b=>b.dataset.hull)`);
  for (const hull of hulls) {
    await page.click(`.shipyard-grid button[data-hull="${hull}"]`); await sleep(300);
    holds[hull] = await page.js(`(()=>{const row=[...document.querySelectorAll('.shipyard-selection .shipyard-stats *')].map(e=>e.innerText).join('|');const m=/Cargo hold\\s*\\|?\\s*(\\d+) units/.exec(document.querySelector('.shipyard-selection').innerText.replace(/\\n+/g,' '));return m?Number(m[1]):null;})()`);
  }
  console.log('shipyard holds', JSON.stringify(holds));
  c('every shipyard card shows a hold of at least 5 units', Object.values(holds).every((n) => n >= 5), JSON.stringify(holds));
  c('Caravan is the largest', holds.caravan === Math.max(...Object.values(holds)), JSON.stringify(holds));
  await page.click('.shipyard-grid button[data-hull="caravan"]'); await sleep(500);
  await page.js(`document.querySelector('.shipyard-selection')?.scrollIntoView({block:'start'})`); await sleep(500);
  await page.shot('01-shipyard-caravan-hold');
  await page.click('.shipyard-grid button[data-hull="meridian"]'); await sleep(500);
  await page.js(`document.querySelector('.shipyard-selection')?.scrollIntoView({block:'start'})`); await sleep(300);
  await page.shot('01b-shipyard-meridian-hold');

  c('open Outfitter', await page.clickText('Outfitter'));
  c('ship view', await page.waitForSelector('.ship-stage', 20000)); await sleep(1000);
  const before = {bars: await bars(), hold: await state('p.cargoCapacity'), credits: await state('p.account.credits')};
  console.log('before', JSON.stringify(before));
  c('starter hold is 14', before.hold === 14, String(before.hold));
  c('hold slot is shown', await page.waitForSelector('[data-mount-slot=hold]', 10000));
  await page.click('[data-mount-slot=hold]'); await sleep(500);
  await tab('Dealer'); await sleep(400);
  c('Mass expansion I on the shelf', await page.click('.outfitter-catalog .eq-tile[data-item-id="massExpansionS"]')); await sleep(900);
  await page.js(`document.querySelector('#eq-inspector-dealer')?.scrollIntoView({block:'center'})`); await sleep(300);
  await page.shot('02-mass-expansion-card');
  const card = await page.js(`document.querySelector('#eq-inspector-dealer')?.innerText.replace(/\\n+/g,' | ')`);
  console.log('card', card);
  c('card names the hold given up and the fitting capacity gained', /5 units \| Hold given up \| 550 kg \| Fitting capacity/.test(card), card);
  c('buy', await page.click('#eq-inspector-dealer [data-action=buy]')); await sleep(1800);
  const after = {bars: await bars(), hold: await state('p.cargoCapacity'), credits: await state('p.account.credits')};
  console.log('after', JSON.stringify(after));
  c('hold fell to 9', after.hold === 9, String(after.hold));
  c('fitting capacity rose to 2,600 kg', after.bars.some((t) => /Fitting [\d,]+ \/ 2,600 kg/.test(t)), JSON.stringify(after.bars));
  c('hold bar reads 9 units, 5 converted', after.bars.some((t) => /Cargo hold 9 units · 5 converted/.test(t)), JSON.stringify(after.bars));
  c('70 cr charged', before.credits - after.credits === 70, before.credits + ' -> ' + after.credits);
  await page.js(`window.scrollTo(0,0);document.querySelector('.ship-stage')?.scrollIntoView({block:'start'})`); await sleep(500);
  await page.shot('03-fitted-hold-and-fitting-numbers');
  // Unfit again from the slot.
  // The hold slot is already the active filter, so a click would clear it: click until the ship inspector is showing.
  for (let i = 0; i < 2 && !(await page.js(`!!document.querySelector('#eq-inspector-ship [data-action=store],#eq-inspector-ship [data-action=unfit]')`)); i++) { await page.click('[data-mount-slot=hold]'); await sleep(900); }
  c('unfit', await page.click('#eq-inspector-ship [data-action=store]') || await page.click('#eq-inspector-ship [data-action=unfit]')); await sleep(1800);
  const back = {bars: await bars(), hold: await state('p.cargoCapacity')};
  console.log('back', JSON.stringify(back));
  c('unfitting restores the hold to 14', back.hold === 14, String(back.hold));
  c('and the fitting capacity to 2,050 kg', back.bars.some((t) => /Fitting [\d,]+ \/ 2,050 kg/.test(t)), JSON.stringify(back.bars));
  c('no page errors', page.errors.length === 0, String(page.errors[0] ?? ''));
} catch (e) { c('script', false, e.message); await page.shot('99-failure').catch(() => {}); }
finally { host.stop(); }
await checks.finish(page, 'results.json');
