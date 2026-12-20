// Live browser check of the Caravan freighter: shipyard card at Babylon 5, buy and board through the shipyard
// buttons, fit six pulse cannons on the side hardpoints (real outfitter orders), fly near the station, then hold
// the trigger on a raider ahead with attackers on both beams: the side guns fire forward and leave those alone.
//   node tools/validation/caravan-edge.mjs <basePort> [outDir]
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {BOT_HOOK, botInput, botOn, gameState} from './lib/bot.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a base port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/caravan-edge');
const checks = createChecks(); let page, staging;
const me = async () => (await gameState(page))?.pilots?.find((p) => p.account);
const clickText = (text) => page.clickText(text);
try {
  page = await launchEdge({name: 'caravan', outDir, width: 1400, height: 900, hooks: [BOT_HOOK]});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/caravan-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control')});
  checks.check('joined', await joinAsPilot(page, staging.url, 'Hauler'));
  let r = await staging.command('dock');
  checks.check('docked at Babylon 5', r.state?.docked === true, JSON.stringify(r.state));
  checks.check('shipyard tab', await page.waitFor(`[...document.querySelectorAll('button')].some(b=>b.offsetParent&&b.innerText.trim().startsWith('Shipyard'))`, 40000));
  await clickText('Shipyard');
  checks.check('Caravan card listed', await page.waitForSelector('.shipyard-grid button[data-hull="caravan"]', 20000));
  await page.js(`document.querySelector('.shipyard-grid button[data-hull="caravan"]').click()`); await sleep(800);
  await page.js(`document.querySelector('.shipyard-selection')?.scrollIntoView({block:'start'})`); await sleep(400);
  await page.shot('01-shipyard-card');
  const card = await page.js(`document.querySelector('.shipyard-selection')?.innerText??''`);
  checks.check('card shows price and hold, and no broadside row', /2400 cr/.test(card) && /160 units/.test(card) && !/Broadside/.test(card), card.slice(0, 300));
  checks.check('buy', await clickText('Buy and park'));
  checks.check('board button', await page.waitFor(`[...document.querySelectorAll('button')].some(b=>b.offsetParent&&b.innerText.trim().startsWith('Board Caravan'))`, 15000));
  await clickText('Board Caravan');
  checks.check('Caravan is the active ship', await page.waitFor(`globalThis.b5LastState?.pilots?.find(x=>x.account)?.hullId==='caravan'`, 15000));
  r = await staging.command('fit');
  checks.check('six side guns fitted', (r.state?.loadoutId.match(/broadside/g) ?? []).length === 6, JSON.stringify(r.state));
  r = await staging.command('near'); await sleep(2500);
  await botOn(page, true);
  for (let i = 0; i < 10; i++) { await botInput(page, {}); await sleep(100); }
  await page.shot('02-flight-near-station');
  r = await staging.command('fight'); const start = r.state?.targets ?? []; await sleep(1200);
  for (let i = 0; i < 4; i++) { await botInput(page, {power: 'weapons'}); await sleep(120); }
  let best = 0, frame = 0;
  for (let i = 0; i < 60; i++) {
    await botInput(page, {fire: true}); await sleep(90);
    const state = await gameState(page), self = state?.pilots?.find((p) => p.account);
    const shots = (state?.shots ?? []).filter((x) => x.ownerId === self?.id && x.mountId?.startsWith('broadside'));
    best = Math.max(best, shots.length);
    // Keep a burst of frames while side-gun rounds are in flight; the reviewer picks the clearest.
    if (shots.length && i > 4 && frame < 10) await page.shot('03-side-guns-' + String(++frame).padStart(2, '0'));
  }
  r = await staging.command('status');
  const damaged = (r.state?.targets ?? []).filter((t) => t.hull < (start.find((s) => s.id === t.id)?.hull ?? 0)).map((t) => t.id);
  checks.check('side-gun shots seen by the client', best > 0, 'max live side-gun shots ' + best);
  checks.check('only the raider ahead takes hits', damaged.join() === 'raider-0', JSON.stringify({start, now: r.state?.targets}));
  checks.check('no page errors', page.errors.length === 0, page.errors.slice(0, 3).join(' | '));
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, 'results.json');
