// Headless Edge review of fleets, formations and faction wars (docs/plans/fleets-formations-plan.md).
// Usage: node tools/validation/fleets-formations-edge.mjs <port> <outDir>      port from your assigned range (one staging host)
// Pictures: wedge formation in cruise, a station patrol with its capital, a 2259 Centauri-Narn clash (two frames), and a frame-rate reading
// in the busiest system against an empty one. Software GL, so only the comparison between the two readings means anything.
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {BOT_HOOK, gameState} from './lib/bot.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const port = Number(process.argv[2]);
if (!port) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/fleets-edge');
const secrets = [], checks = createChecks(secrets); let page, staging;
const fps = (ms = 6000) => page.js(`new Promise(done=>{let n=0;const t0=performance.now();const tick=()=>{n++;if(performance.now()-t0<${ms})requestAnimationFrame(tick);else done(Math.round(10*n/((performance.now()-t0)/1000))/10);};requestAnimationFrame(tick);})`);
const contacts = async () => (await gameState(page))?.traffic?.length ?? -1;
const results = {};
try {
  page = await launchEdge({name: 'fleets', outDir, hooks: [BOT_HOOK], width: 1280, height: 720});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/fleets-formations-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  checks.check('joined', await joinAsPilot(page, staging.url, 'Fleet review'));

  let r = await staging.command('cruise');
  results.cruise = r.outcome;
  await sleep(1500);
  await page.shot('01-wedge-cruise');
  checks.check('cruise staged', r.outcome.ok, JSON.stringify(r.outcome));

  r = await staging.command('patrol');
  results.patrol = r.outcome;
  await sleep(1500);
  await page.shot('02-station-patrol');
  checks.check('patrol staged', r.outcome.ok, JSON.stringify(r.outcome));

  r = await staging.command('clash', {dx: 900, dz: 900}, 90000);
  results.clash = r.outcome;
  checks.check('clash staged', r.outcome.ok, JSON.stringify(r.outcome));
  // The camera is re-aimed at the battle before each frame; a frame every few seconds, the best are kept.
  for (const [name, wait] of [['03-clash-opening', 3000], ['04-clash-midfight', 5000], ['05-clash-late', 7000]]) {
    await sleep(wait);
    const aim = await staging.command('aim', {offset: 380, up: 90});
    results[name] = aim.outcome;
    await sleep(120);
    await page.shot(name);
  }
  results.clashCount = (await staging.command('count')).outcome;
  results.fpsBusy = await fps();
  results.contactsBusy = await contacts();

  await staging.command('quiet');
  await sleep(3000);
  results.fpsQuiet = await fps();
  results.contactsQuiet = await contacts();
  checks.check('page errors', page.errors.length === 0, page.errors[0]);
  console.log(JSON.stringify(results));
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, 'results.json');
