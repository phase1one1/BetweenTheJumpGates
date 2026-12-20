// In-game check of the Vorlon ships: buy the Vorlon fighter at the real Vorlon Homeworld yard with the compact, fly it,
// and see the invulnerable set-piece transport, fighter escort and planet-killer spawned by the real mission effect.
//   node tools/validation/vorlon-ships-edge.mjs <basePort> [outDir]     (uses basePort; the backend takes basePort+9)
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {BOT_HOOK, botInput, botOn, gameState} from './lib/bot.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a base port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/vorlon-ships-edge');
const secrets = [], checks = createChecks(secrets); let page, staging;
try {
  page = await launchEdge({name: 'vorlon-ships', outDir, width: 1280, height: 800, hooks: [BOT_HOOK]});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/vorlon-ships-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control')});
  checks.check('joined', await joinAsPilot(page, staging.url, 'Envoy'));
  const bought = await staging.command('buy');
  checks.check('bought and boarded the Vorlon fighter at the homeworld', bought.state?.hullId === 'vorlon-fighter' && bought.state.credits === 10000 - 6000,
    JSON.stringify(bought));
  const shown = await staging.command('show');
  const kinds = (shown.state?.vorlon ?? []).map((s) => s.hullId).sort().join(',');
  checks.check('set-piece ships spawned, all invulnerable', kinds === 'vorlon-fighter,vorlon-fighter,vorlon-planet-killer,vorlon-transport' &&
    shown.state.vorlon.every((s) => s.invulnerable), JSON.stringify(shown.state));
  await sleep(4000); await page.shot('01-vorlon-fighter-and-transport');
  await botOn(page, true);
  for (let i = 0; i < 12; i++) { await botInput(page, {thrust: 1, turn: .4}); await sleep(100); }
  await sleep(1500); await page.shot('02-turning');
  const state = await gameState(page);
  checks.check('flying the Vorlon fighter', state?.pilots?.some((p) => p.account && p.hullId === 'vorlon-fighter'), JSON.stringify(state?.pilots?.map((p) => p.hullId)));
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, 'results.json');
