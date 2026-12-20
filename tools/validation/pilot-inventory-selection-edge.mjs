// Regression: the Pilot inventory must redraw a pinned loose or parked outfit.
// Usage: node tools/validation/pilot-inventory-selection-edge.mjs <port> [outDir]
import assert from 'node:assert/strict';
import {join, resolve} from 'node:path';
import {createChecks, launchEdge} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const port = Number(process.argv[2]);
if (!port) throw Error('Pass a disposable test port.');
const outDir = resolve(process.argv[3] ?? '.tmp/pilot-inventory-selection');
const secrets = [], checks = createChecks(secrets);
let staging, page;
try {
  const staticRoot = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script:'tools/validation/outfitter-installed-host.mjs', port, staticRoot, controlDir:join(outDir,'control')});
  secrets.push(...staging.secrets);
  page = await launchEdge({name:'pilot-inventory-selection', outDir, width:1280, height:720});
  assert.ok(await joinAsPilot(page, staging.url, 'Locker check', {focus:false}));
  assert.ok(await page.clickText('Request docking'));
  assert.ok(await page.waitForSelector('#portServices [data-service="outfitter"]', 30000, {visible:true}));
  assert.ok((await staging.command('stock')).outcome.ok);
  assert.ok(await page.click('#openPilotInfo'));
  assert.ok(await page.click('[data-pilot-page="inventory"]'));
  for (const [id, canDiscard] of [['squad-regular',true],['squad-parked',false]]) {
    const tile = '[data-inventory-item="'+id+'"]';
    assert.ok(await page.waitForSelector(tile,10000,{visible:true}));
    assert.ok(await page.click(tile));
    assert.ok(await page.click('[data-pilot-page="record"]'));
    assert.ok(await page.click('[data-pilot-page="inventory"]'));
    const inspector = await page.js(`(() => {
      const panel = document.querySelector('.pilot-item-inspector');
      return {text:panel?.innerText, discard:!!panel?.querySelector('[data-item-drop]'),
        selected:document.querySelector(${JSON.stringify(tile)})?.getAttribute('aria-pressed')};
    })()`);
    checks.check('Selection survives redraw: '+id,
      inspector.text?.includes('Regime boarding squad') && inspector.discard===canDiscard && inspector.selected==='true',
      JSON.stringify(inspector).slice(0,280));
    await page.shot(id);
  }
  checks.check('No browser errors', page.errors.length === 0, page.errors[0]);
} catch (error) {
  checks.check('Inventory scenario reached its assertions', false, error.message);
} finally {
  try { await staging?.stop(); }
  finally { await checks.finish(page, join(outDir,'results.json')); }
}
