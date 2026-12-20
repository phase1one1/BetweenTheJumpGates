// Headless Edge: a rank 3 pilot at a Narn port in 2260 sees "possible gear" on a combat contract's reward line.
// Usage: node tools/validation/contract-gear-edge.mjs <port> <width> <height> [outDir]
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const base = Number(process.argv[2]), width = Number(process.argv[3] ?? 1920), height = Number(process.argv[4] ?? 1080);
if (!base) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[5] ?? '.tmp/contract-gear/' + width + 'x' + height);
const secrets = [], checks = createChecks(secrets);
let page, staging;
try {
  page = await launchEdge({name: 'contract-gear', outDir, width, height});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/contracts-terminal-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  checks.check('joined', await joinAsPilot(page, staging.url, 'Gear review'));
  await staging.command('year', {year: 2260});
  await staging.command('rank', {rank: 3});
  await staging.command('level', {level: 12});
  await staging.command('dock', {systemId: 'narn', siteId: 'narn-port'});
  checks.check('docked', await page.waitFor(`!!globalThis.b5LastState?.pilots?.find(p=>p.account)?.docked`, 20000));
  await sleep(2500);
  await page.click('#portServices button[data-service="missions"]');
  checks.check('offers listed', await page.waitForSelector('.port-desk-panel .contract-item', 15000, {visible: true}));
  const found = await page.js(`(()=>{for(const i of document.querySelectorAll('.contract-item')){i.click();const g=document.querySelector('.contract-detail .contract-card-gear');if(g)return g.innerText;}return null;})()`);
  checks.check('a card shows possible gear', !!found, found);
  await sleep(500);
  await page.shot('contract-card-gear');
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, 'results.json');
