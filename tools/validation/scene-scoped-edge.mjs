// Headless Edge flythrough: the 2.3 occupation customs ship sits at Narn while the declare node is current, then leaves for the gate once the run
// has moved on to the clinic scene. Frames are taken every few seconds; the host command `ship` reports its position and status.
// Usage: node tools/validation/scene-scoped-edge.mjs <port> [outDir]      (port from your assigned range; default outDir .tmp/scene-scoped)
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/scene-scoped');
const secrets = [], checks = createChecks(secrets);
let page, staging;
const where = async () => (await staging.command('ship')).outcome?.result;
try {
  page = await launchEdge({name: 'scene-scoped', outDir, height: 800});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/scene-scoped-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  checks.check('joined', await joinAsPilot(page, staging.url, 'Scene review'));
  const staged = await staging.command('stage');
  checks.check('staged 2.3 at the declare node', JSON.stringify(staged).includes('declared'), JSON.stringify(staged).slice(0, 200));
  await sleep(3000);
  const before = await where();
  checks.check('held while the declare node is current', before && !before.retiring && before.speed === 0, JSON.stringify(before));
  await page.shot('01-held');
  await staging.command('clinic');
  const trail = [];
  for (const [n, wait] of [[2, 1500], [3, 5000], [4, 6000], [5, 8000]]) {
    await sleep(wait);
    const s = await where();
    trail.push(s);
    await page.shot('0' + n + '-leaving');
  }
  checks.check('released with its role line', trail[0]?.retiring && trail[0].status === 'Inspection over · returning to patrol', JSON.stringify(trail[0]));
  checks.check('it moves away', trail.at(-1) === null || Math.abs((trail.at(-1)?.z ?? 1e9) - before.z) > 100 || trail.at(-1)?.speed > 0, JSON.stringify(trail));
  console.log(JSON.stringify({before, trail}));
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, 'results.json');
