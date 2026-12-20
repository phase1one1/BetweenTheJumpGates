// Regression (owner 2026-12-05): the Pilot information ship tab shows the Outfitter's own outfit card, with the same numbers.
// The ship tab once showed a reactor at 15 MW (its bonus alone) while the Outfitter showed 43 MW (hull output plus the bonus).
// Usage: node tools/validation/pilot-ship-card-edge.mjs <port> [outDir]
import {join, resolve} from 'node:path';
import {createChecks, launchEdge} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const port = Number(process.argv[2]);
if (!port) throw Error('Pass a disposable test port.');
const outDir = resolve(process.argv[3] ?? '.tmp/pilot-ship-card');
const secrets = [], checks = createChecks(secrets);
let staging, page;
const readCard = selector => `(() => {
  const card = document.querySelector(${JSON.stringify(selector)});
  if (!card) return null;
  return {name: card.querySelector('.oc-name')?.textContent,
    stats: [...card.querySelectorAll('.oc-stat')].map(cell => cell.dataset.stat + '=' + cell.querySelector('.oc-value')?.textContent)};
})()`;
try {
  const staticRoot = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script:'tools/validation/outfitter-installed-host.mjs', port, staticRoot, controlDir:join(outDir,'control')});
  secrets.push(...staging.secrets);
  page = await launchEdge({name:'pilot-ship-card', outDir, width:1280, height:720});
  if (!await joinAsPilot(page, staging.url, 'Card check', {focus:false})) throw Error('join failed');
  if (!await page.clickText('Request docking')) throw Error('no docking button');
  if (!await page.waitForSelector('#portServices [data-service="outfitter"]', 30000, {visible:true})) throw Error('never docked');
  if (!(await staging.command('stock')).outcome.ok) throw Error('stock command failed');
  // The ship tab: every installed slot's card.
  await page.click('#openPilotInfo');
  await page.click('[data-pilot-page="ship"]');
  await page.waitForSelector('.mount-inspector .oc', 10000, {visible:true});
  const mounts = await page.js(`[...document.querySelectorAll('.mount-slot')].filter(b => b.textContent !== '+').map(b => b.dataset.mount)`);
  const pilotCards = {};
  for (const mount of mounts) {
    await page.click('.mount-slot[data-mount="' + mount + '"]');
    pilotCards[mount] = await page.js(readCard('.mount-inspector .oc'));
    if (mount === 'reactor' || mount === mounts[0]) await page.shot('pilot-' + mount);
  }
  checks.check('Ship tab shows an outfit card for every installed slot', mounts.length > 3 && mounts.every(m => pilotCards[m]?.name),
    JSON.stringify(pilotCards).slice(0, 300));
  checks.check('Ship tab has no old inspector markup', !(await page.js(`!!document.querySelector('.mount-instance,.mount-inspector dl:not(.oc-details)')`)));
  // The Outfitter's ship view: the hover card of the same slots.
  await page.key?.('Escape');
  await page.js(`document.getElementById('pilotInformation')?.close()`);
  await page.click('#portServices [data-service="outfitter"]');
  await page.waitForSelector('[data-mount-slot]', 15000, {visible:true});
  const compared = [];
  for (const mount of mounts) {
    const shown = await page.js(`(() => {
      const button = document.querySelector('[data-mount-slot="${mount}"]');
      if (!button) return false;
      button.dispatchEvent(new PointerEvent('pointerenter', {pointerType:'mouse'}));
      return true;
    })()`);
    if (!shown) continue;
    const outfitter = await page.js(readCard('#ship-slot-card .oc'));
    if (mount === 'reactor') await page.shot('outfitter-reactor');
    await page.js(`document.querySelector('[data-mount-slot="${mount}"]')?.dispatchEvent(new PointerEvent('pointerleave', {pointerType:'mouse'}))`);
    compared.push(mount);
    checks.check('Same card in both screens: ' + mount, JSON.stringify(outfitter) === JSON.stringify(pilotCards[mount]),
      'pilot ' + JSON.stringify(pilotCards[mount]) + ' outfitter ' + JSON.stringify(outfitter));
  }
  checks.check('The reactor was compared', compared.includes('reactor'), compared.join(','));
  checks.check('No browser errors', page.errors.length === 0, page.errors[0]);
} catch (error) {
  checks.check('Scenario reached its assertions', false, error.message);
} finally {
  try { await staging?.stop(); }
  finally { await checks.finish(page, join(outDir, 'results.json')); }
}
