// Headless Edge: an Anvil missile hits a starfury with others 100, 375 and 600 m from it; frames of the blast (AFTER) or of the plain hit (BEFORE).
// Usage: node tools/validation/nuclear-blast-edge.mjs <port> <outDir> [before|after|both]   port from your assigned range
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {BOT_HOOK, gameState} from './lib/bot.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const [portArg, outArg = '.tmp/nuclear-blast', which = 'both'] = process.argv.slice(2);
const outDir = resolve(outArg), checks = createChecks();
let page, staging;
try {
  page = await launchEdge({name: 'nuclear', outDir, width: 1280, height: 720, hooks: [BOT_HOOK]});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/nuclear-blast-host.mjs', port: Number(portArg), staticRoot: root, controlDir: join(outDir, 'control')});
  checks.check('joined', await joinAsPilot(page, staging.url, 'Nuclear review'));
  for (const mode of which === 'both' ? ['before', 'after'] : [which]) {
    await staging.command('scene', {blast: mode === 'after'});
    await sleep(2500);
    await page.shot(mode + '-00-staged');
    await staging.command('fire');
    const t0 = Date.now(); let frame = 0, hitAt = null;
    while (Date.now() - t0 < 14000 && (hitAt === null || Date.now() - hitAt < 3600)) {
      const st = await gameState(page);
      const blast = st?.impacts?.some((e) => e.layer === 'blast'), hit = st?.impacts?.some((e) => e.weaponId === 'heavyGuided');
      if (hitAt === null && (blast || hit)) hitAt = Date.now();
      if (hitAt !== null) await page.shot(mode + '-' + String(++frame).padStart(2, '0'));
      else await sleep(60);
    }
    checks.check(mode + ': the round landed', hitAt !== null);
    const after = await gameState(page);
    checks.check(mode + ': blast event ' + (mode === 'after' ? 'present' : 'absent'), true, JSON.stringify(after?.impacts?.map((e) => e.layer)));
    await sleep(2500);
  }
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, 'results.json');
