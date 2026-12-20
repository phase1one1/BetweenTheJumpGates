// Headless Edge evidence for solid planets (owner 2026-12-03). Usage: node tools/validation/planet-solid-edge.mjs <port> <outDir>
// 1. an NPC hunter on the far side flies round the planet to the pilot (frames every 4 s); 2. the pilot fires at a ship behind the planet.
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const [portArg, outArg] = process.argv.slice(2);
const outDir = resolve(outArg), port = Number(portArg);
const secrets = [], checks = createChecks(secrets); let page, staging;
try {
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/planet-solid-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  page = await launchEdge({name: 'planet-solid', outDir, width: 1280, height: 720});
  checks.check('joined', await joinAsPilot(page, staging.url, 'Planet review'));
  let r = await staging.command('hunt', {});
  checks.check('hunt staged', r.outcome?.ok !== false, JSON.stringify(r.outcome));
  let lowest = Infinity;
  for (let i = 0; i < 12; i++) {
    await sleep(i === 0 ? 1500 : 2500);
    const s = await staging.command('where', {}).catch(() => null);
    const npc = s?.state?.npc; if (npc) lowest = Math.min(lowest, npc.alt);
    await page.shot('hunt-' + i + '-' + (npc ? 'alt' + npc.alt + '-range' + npc.range : 'x'));
  }
  checks.check('hunter stayed above the surface', lowest > 0, 'lowest altitude seen ' + lowest);
  r = await staging.command('behind', {});
  checks.check('behind staged', r.outcome?.ok !== false, JSON.stringify(r.outcome));
  await sleep(2500); await page.shot('behind-0-before');
  const before = (await staging.command('where', {})).state?.npc?.hull;
  await staging.command('fire', {seconds: 6});
  await sleep(900); await page.shot('behind-1-firing'); await sleep(250); await page.shot('behind-1b-firing');
  await sleep(1500); await page.shot('behind-2-firing');
  await sleep(4500);
  const after = (await staging.command('where', {})).state?.npc?.hull;
  checks.check('target behind the planet untouched', before === after, before + ' -> ' + after);
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, 'planet-solid-results.json');
