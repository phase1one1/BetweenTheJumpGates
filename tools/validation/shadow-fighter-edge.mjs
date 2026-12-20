// In-game check of the player Shadow fighter: at the real Z'ha'dum berth, a Shadow compact holder sees it in the shipyard, buys it for
// 6,000 cr, boards it and launches.   node tools/validation/shadow-fighter-edge.mjs <basePort> [outDir]   (the backend takes basePort+9)
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {BOT_HOOK, botInput, botOn, gameState} from './lib/bot.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a base port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/evidence/shadow-fighter');
const secrets = [], checks = createChecks(secrets); let page, staging;
try {
  page = await launchEdge({name: 'shadow-fighter', outDir, width: 1280, height: 720, hooks: [BOT_HOOK]});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/shadow-fighter-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control')});
  checks.check('joined', await joinAsPilot(page, staging.url, 'Envoy'));
  const docked = await staging.command('dock');
  await sleep(2500); await page.shot('01-docked-at-zhadum');
  await page.clickText('Shipyard'); await sleep(1500); await page.shot('02-shipyard');
  const text = await page.js('document.body.innerText');
  checks.check('the shipyard lists the Shadow fighter at 6,000 cr', /Shadow fighter/.test(text) && /6,?000/.test(text), text.slice(0, 600));
  await page.clickText('Buy'); await sleep(1500);
  const bought = await staging.command('show');
  checks.check('bought the Shadow fighter for 6,000 cr', bought.state?.parked === 1 && bought.state.credits === 10000 - 6000, JSON.stringify(bought));
  await page.shot('02b-bought');
  await page.clickText('Board'); await sleep(1500);
  const boarded = await staging.command('show');
  checks.check('boarded the Shadow fighter', boarded.state?.hullId === 'shadow-fighter', JSON.stringify(boarded));
  await sleep(1500); await page.shot('03-boarded');
  const launched = await staging.command('launch');
  await sleep(2500);
  await botOn(page, true);
  for (let i = 0; i < 12; i++) { await botInput(page, {thrust: 1, turn: .4}); await sleep(100); }
  await sleep(1500); await page.shot('04-in-flight');
  const state = await gameState(page);
  checks.check('flying the Shadow fighter', state?.pilots?.some((p) => p.account && p.hullId === 'shadow-fighter'), JSON.stringify(state?.pilots?.map((p) => p.hullId)));
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, 'results.json');
