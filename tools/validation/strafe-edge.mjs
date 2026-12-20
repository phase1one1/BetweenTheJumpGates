// Headless Edge check of the NPC fighter strafing loop (owner decision 2026-11-28, spec 7.3): a hostile Starfury runs in on the pilot,
// breaks off, extends to its standoff and turns back in, instead of orbiting at about 170 m. The pilot flies on idle; the staging host
// reports the fighter's range and phase. Takes a picture when the fighter is mid run-in.
// Usage: node tools/validation/strafe-edge.mjs <port> <outDir>      (port from your assigned range; uses port and port+10)
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const port = Number(process.argv[2]);
const outDir = resolve(process.argv[3] ?? '.tmp/strafe');
if (!port) throw new Error('Pass a port from your assigned range.');
const secrets = [], checks = createChecks(secrets);
let page, staging;
try {
  page = await launchEdge({name: 'strafe', outDir, height: 900});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/strafe-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  checks.check('joined', await joinAsPilot(page, staging.url, 'Strafe review', {settleMs: 2500}));
  console.log('stage', JSON.stringify(await staging.command('stage')));
  console.log('probe', JSON.stringify(await staging.command('probe')));
  const samples = []; let shot = false;
  for (let i = 0; i < 70; i++) {
    await sleep(500);
    let v; try { v = (await staging.command('probe', {}, 4000)).state; } catch { console.log('host stopped answering at sample', i); break; }
    if (!v) continue;
    samples.push(v);
    if (!shot && v.phase === 'in' && v.range > 220 && v.range < 480) { await page.shot('01-mid-strafing-pass'); shot = true; }
  }
  const ranges = samples.map((s) => s.range), passes = Math.max(0, ...samples.map((s) => s.passes ?? 0));
  console.log('range min/max', Math.min(...ranges), Math.max(...ranges), 'passes', passes);
  checks.check('the fighter made several passes', passes >= 2, 'passes ' + passes);
  checks.check('it extends past 380 m between passes', Math.max(...ranges) > 380, 'max ' + Math.max(...ranges));
  if (!shot) await page.shot('01-fallback');
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
finally { await staging?.stop(); }
await checks.finish(page, 'results.json');
