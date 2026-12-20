// Live browser check of the techno-mage transport and the Sun-Hawk: buy each through the real shipyard buttons
// (the haven berth with haven authorization; the Zhabar yard), board it, fly near the berth, and view NPC
// set-piece copies of both models in flight.
//   node tools/validation/mage-sunhawk-edge.mjs <basePort> [outDir]
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {BOT_HOOK, botInput, botOn} from './lib/bot.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a base port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/mage-sunhawk-edge');
const checks = createChecks(); let page, staging;
const buttonStarting = (text) => `[...document.querySelectorAll('button')].some(b=>b.offsetParent&&b.innerText.trim().startsWith(${JSON.stringify(text)}))`;
async function buyAndBoard(hullId, price, boardLabel, shot) {
  checks.check(hullId + ' shipyard tab', await page.waitFor(buttonStarting('Shipyard'), 40000));
  await page.clickText('Shipyard');
  checks.check(hullId + ' card listed', await page.waitForSelector(`.shipyard-grid button[data-hull="${hullId}"]`, 20000));
  const listed = await page.js(`[...document.querySelectorAll('.shipyard-grid button')].map(b=>b.dataset.hull)`);
  await page.js(`document.querySelector('.shipyard-grid button[data-hull="${hullId}"]').click()`); await sleep(800);
  await page.js(`document.querySelector('.shipyard-selection')?.scrollIntoView({block:'start'})`); await sleep(400);
  await page.shot(shot);
  const card = await page.js(`document.querySelector('.shipyard-selection')?.innerText??''`);
  checks.check(hullId + ' card shows its price', card.includes(price + ' cr'), card.slice(0, 200));
  checks.check(hullId + ' buy', await page.clickText('Buy and park'));
  checks.check(hullId + ' board button', await page.waitFor(buttonStarting(boardLabel), 15000));
  await page.clickText(boardLabel);
  checks.check(hullId + ' is the active ship', await page.waitFor(`globalThis.b5LastState?.pilots?.find(x=>x.account)?.hullId===${JSON.stringify(hullId)}`, 15000));
  return listed;
}
async function fly(shot) {
  await staging.command('near'); await sleep(2500);
  await botOn(page, true);
  for (let i = 0; i < 10; i++) { await botInput(page, {}); await sleep(100); }
  await page.shot(shot);
}
try {
  page = await launchEdge({name: 'mage-sunhawk', outDir, width: 1400, height: 900, hooks: [BOT_HOOK]});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/mage-sunhawk-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control')});
  checks.check('joined', await joinAsPilot(page, staging.url, 'Mage'));
  let r = await staging.command('haven');
  checks.check('docked at the haven', r.state?.docked === true && r.state?.portId === 'outer_veil-port', JSON.stringify(r.state));
  const havenStock = await buyAndBoard('technomage', 3200, 'Board Techno-mage', '01-haven-shipyard');
  checks.check('the haven lists only the transport', havenStock.length === 1, JSON.stringify(havenStock));
  await fly('02-transport-flight');
  await botOn(page, false);
  r = await staging.command('drazi');
  checks.check('docked at Zhabar', r.state?.docked === true, JSON.stringify(r.state));
  const drazi = await buyAndBoard('sun-hawk', 4800, 'Board Sun-Hawk', '03-zhabar-shipyard');
  checks.check('Zhabar does not list the transport', !drazi.includes('technomage'), JSON.stringify(drazi));
  await fly('04-sun-hawk-flight');
  await staging.command('pair'); await sleep(2500);
  for (let i = 0; i < 6; i++) { await botInput(page, {}); await sleep(100); }
  await page.shot('05-set-piece-pair');
  checks.check('no page errors', page.errors.length === 0, page.errors.slice(0, 3).join(' | '));
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, 'results.json');
