// Headless Edge: a failed escort leaves the run at transportLost; the scene shows "Try again from ..." beside the failure choice.
// Usage: node tools/validation/retry-step-edge.mjs <port> [outDir]
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/retry-step');
const secrets = [], checks = createChecks(secrets);
let page, staging;
try {
  page = await launchEdge({name: 'retry-step', outDir, width: 1280, height: 720});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/retry-step-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  checks.check('joined', await joinAsPilot(page, staging.url, 'Retry review'));
  const staged = await staging.command('stage', {});
  checks.check('staged at transportLost', JSON.stringify(staged).includes('transportLost'), JSON.stringify(staged));
  await sleep(3000);
  const found = await page.waitFor(`!!document.querySelector('[data-mission-control$=":retry"]')`, 20000);
  checks.check('retry button shown', found);
  await page.shot('01-failure-scene');
  if (found) {
    await page.click('[data-mission-control$=":retry"]');
    checks.check('retry button gone after retry', await page.waitFor(`!document.querySelector('[data-mission-control$=":retry"]')`, 20000));
    await sleep(1500);
    await page.shot('02-after-retry');
  }
} finally {
  await staging?.stop?.();
  await page?.close?.();
  checks.finish(outDir, 'results.json');
}
