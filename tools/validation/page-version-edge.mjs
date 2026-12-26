// Headless Edge: a page left open while the server is updated loads the new version when its pilot launches, and then finds the port's contracts.
// Usage: node tools/validation/page-version-edge.mjs <port> [outDir]      (port from your assigned range; default outDir .tmp/page-version)
import {readFileSync, writeFileSync, copyFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
import {startScript} from '../../apps/client/page-version.mjs';

const port = Number(process.argv[2]);
if (!port) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/page-version');
const secrets = [], checks = createChecks(secrets);
let page, staging;
try {
  page = await launchEdge({name: 'page-version', outDir, width: 1280, height: 720});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/contracts-terminal-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  await page.goto(staging.url);
  await page.waitForSelector('#callsign', 60000);
  const running = () => page.js(`[...document.scripts].map(s=>s.src).join(' ')`).then(startScript);
  const own = await running();
  checks.check('the page runs a built script', !!own, own);
  // The update: the same code under the name a new build would give it.
  const next = 'index-UPDATED1.js', index = join(root, 'index.html');
  copyFileSync(join(root, 'assets', own), join(root, 'assets', next));
  writeFileSync(index, readFileSync(index, 'utf8').replaceAll(own, next));
  await page.type('#callsign', 'Page version');
  await page.waitFor(`!document.querySelector('#launchButton').disabled`);
  await page.click('#launchButton');
  checks.check('launching loads the new version', await page.waitFor(`[...document.scripts].some(s=>s.src.includes('${next}'))`, 30000), await running());
  checks.check('the page says why', await page.waitFor(`/was updated while this page was open/.test(document.querySelector('#status')?.innerText??'')`, 30000));
  await page.shot('updated-notice');
  checks.check('and then joins', await joinAsPilot(page, staging.url, 'Page version'));
  await staging.command('year', {year: 2262});
  await staging.command('dock', {systemId: 'epsilon', siteId: 'station'});
  await sleep(2500);
  await page.click('#portServices button[data-service="missions"]');
  checks.check('Babylon 5 lists contracts in 2262', await page.waitForSelector('.port-desk-panel .contract-item', 15000, {visible: true}));
  await page.shot('contracts');
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
finally { try { await checks.finish(page, 'results.json'); } finally { await staging?.stop(); } }
