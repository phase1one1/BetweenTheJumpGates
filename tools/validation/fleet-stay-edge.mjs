// Headless Edge flythrough of a fleet wave reaching its midpoint, holding, then moving on (fleet stay). Usage: node tools/validation/fleet-stay-edge.mjs <port> [outDir]
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/fleet-stay');
const secrets = [], checks = createChecks(secrets);
let page, staging;
try {
  page = await launchEdge({name: 'fleet-stay', outDir, width: 1280, height: 720, extraArgs: ['--mute-audio']});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/fleet-stay-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  checks.check('joined', await joinAsPilot(page, staging.url, 'Stay review'));
  const setup = await staging.command('setup', {before: 16});
  console.log(JSON.stringify(setup));
  const log = [];
  const sample = async (label) => { const r = await staging.command('probe'); log.push({label, ...r.state}); console.log(label, JSON.stringify(r.state)); return r.state; };
  const frames = [3, 14, 24, 36, 50, 62];
  let t = 0, shot = 0;
  for (let i = 0; i < 70; i += 1) {
    await sleep(1000); t++;
    const s = await sample('t' + t);
    if (frames.includes(t)) { await staging.command('follow'); await sleep(900); await page.shot(`${String(++shot).padStart(2,'0')}-t${t}`); }
  }
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, 'results.json');
