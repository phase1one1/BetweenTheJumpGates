// Headless Edge: a hostile Vorchan engages the (stationary) pilot with its forward plasma gun and four ion turrets, then an Artemis point-defence
// laser shoots down a missile. Frames go to <outDir> as vorchan-NN.png and pd-NN.png; look at them yourself.
// Usage: node tools/validation/npc-groups-edge.mjs <port> <outDir>      (port from your assigned range; uses port and port+10)
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const port = Number(process.argv[2]);
const outDir = resolve(process.argv[3] ?? '.tmp/npc-groups');
if (!port) throw new Error('Pass a port from your assigned range.');
const secrets = [], checks = createChecks(secrets);
let page, staging;
try {
  page = await launchEdge({name: 'npc-groups', outDir, width: 1280, height: 720});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/npc-groups-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  checks.check('joined', await joinAsPilot(page, staging.url, 'Groups review', {settleMs: 2500}));
  let r = await staging.command('vorchan', {z: 1800});
  checks.check('vorchan spawned', r.outcome.ok, JSON.stringify(r.outcome));
  for (let i = 0; i < 14; i++) {
    await sleep(900); await page.shot('vorchan-' + String(i).padStart(2, '0'));
    if (i % 3 === 0) console.log(JSON.stringify((await staging.command('where')).state));
  }
  r = await staging.command('pd');
  checks.check('pd staged', r.outcome.ok, JSON.stringify(r.outcome));
  for (let i = 0; i < 10; i++) { await sleep(250); await page.shot('pd-' + String(i).padStart(2, '0')); }
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
finally { await staging?.stop(); }
await checks.finish(page, 'results.json');
