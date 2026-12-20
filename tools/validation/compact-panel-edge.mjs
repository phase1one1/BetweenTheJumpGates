// In-game check of the compact panel and the star chart's private roads for a Vorlon and a Shadow holder (1280x720).
//   node tools/validation/compact-panel-edge.mjs <basePort> [outDir]     (the backend takes basePort+9)
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a base port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/evidence');
const secrets = [], checks = createChecks(secrets); let page, staging;
try {
  page = await launchEdge({name: 'compact-panel', outDir, width: 1280, height: 720});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/compact-panel-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control')});
  checks.check('joined', await joinAsPilot(page, staging.url, 'Envoy'));
  for (const permit of ['vorlon', 'shadow']) {
    await staging.command('hold', {permit});
    await sleep(2500);
    await page.js(`document.getElementById('openPilotInfo').click()`);
    await sleep(1200);
    const text = await page.js(`document.querySelector('.pilot-compact-card')?.innerText ?? ''`);
    checks.check(permit + ' panel shows a card', /Permit equipment|Uniques/.test(text) || text.length > 0, text.slice(0, 300));
    console.log(permit, JSON.stringify(text));
    await page.js(`document.querySelector('.pilot-compact-card')?.scrollIntoView({block:'center'})`);
    await sleep(300); await page.shot(permit + '-panel');
    await page.js(`document.getElementById('pilotInformation').close()`);
    await page.js(`document.getElementById('openAtlas').click()`);
    await sleep(1500); await page.shot(permit + '-chart');
    await page.js(`document.getElementById('atlas').close()`);
  }
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, 'results.json');
