// Headless Edge check of the Unique signature capability cues (docs/reviews/item-affix-design-20261127.md part 3.2).
// Usage: node tools/validation/unique-traits-edge.mjs <port> [outDir]      port from your assigned range (uses port only)
// Stages three real situations on a staging host (unique-traits-host.mjs): the Aegis absorb flash, a dark contact marked by the Choir of Nine,
// and a failed breach saved by the Cunningham Rescue Section. Screenshots go to <outDir>; results.json is redacted.
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {BOT_HOOK, gameState, sendMessage} from './lib/bot.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const [portArg, outArg = '.tmp/unique-traits'] = process.argv.slice(2);
const port = Number(portArg);
if (!port) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(outArg);
const secrets = [], checks = createChecks(secrets), c = checks.check;
let page, staging;
const cueText = () => page.js(`document.querySelector('#traitCueLine')?.textContent ?? ''`);
const cueShown = () => page.js(`document.querySelector('#traitCueLine')?.classList.contains('show') ?? false`);
try {
  page = await launchEdge({name: 'unique-traits', outDir, hooks: [BOT_HOOK], width: 1280, height: 800});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/unique-traits-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  c('joined', await joinAsPilot(page, staging.url, 'Cue check'));

  // 1. Grey Council Aegis: a full shield absorbs the first hit with a flare, a HUD line and a chip.
  let r = await staging.command('equip', {grade: 'latticeShield_u'});
  c('Aegis fitted', r.outcome.ok, JSON.stringify(r.outcome));
  await sleep(1500);
  r = await staging.command('hitShield', {damage: 30, fill: true});
  c('Aegis absorbed the hit', r.outcome.ok && /hit shield/.test(r.outcome.result), JSON.stringify(r.outcome));
  c('Aegis cue shown', await page.waitFor(`document.querySelector('#traitCueLine')?.classList.contains('show')`, 8000));
  await sleep(250);
  c('Aegis cue line', /Grey Council Aegis: hit absorbed/.test(await cueText()), await cueText());
  c('Aegis chip in the strip', await page.js(`!!document.querySelector('#traitStrip [data-id=latticeShield]')`));
  await page.shot('01-aegis-absorb');

  // 2. Choir of Nine: the dark contact carries a violet ring on the radar and the contact card says it is marked.
  r = await staging.command('equip', {grade: 'listeningArray_u'});
  c('Choir fitted', r.outcome.ok, JSON.stringify(r.outcome));
  await sleep(1200);
  r = await staging.command('darkContact');
  c('dark contact placed', r.outcome.ok);
  c('Choir cue shown', await page.waitFor(`/Choir of Nine/.test(document.querySelector('#traitCueLine')?.textContent ?? '')`, 8000));
  const state = await gameState(page);
  const contact = state?.traffic?.find((t) => t.id === 'dark-staged');
  c('contact carries the mark', !!contact?.traitMarks && Object.values(contact.traitMarks)[0]?.by === 'listeningArray', JSON.stringify(contact?.traitMarks));
  c('cue never explains the contact', !/shadow/i.test(await cueText()), await cueText());
  await sleep(400);
  await page.shot('02-choir-dark-contact-mark');

  // 3. Cunningham Rescue Section: the breach fails, the team is recovered, the ship stays a disabled wreck.
  r = await staging.command('equip', {grade: 'portMarines_u'});
  c('Rescue Section fitted', r.outcome.ok, JSON.stringify(r.outcome));
  await sleep(1000);
  r = await staging.command('prize');
  c('prize staged', r.outcome.ok, JSON.stringify(r.outcome));
  await sleep(1500);
  const target = (await gameState(page))?.targets?.find((t) => t.boardable);
  c('prize visible and disabled', target?.boardingState === 'disabled', target?.boardingState);
  await sendMessage(page, 'lawOrder', {action: 'plunder', targetId: target.id, attempt: 1});
  c('Rescue cue shown', await page.waitFor(`/team recovered/i.test(document.querySelector('#traitCueLine')?.textContent ?? '')`, 20000));
  await sleep(500);
  const after = (await gameState(page))?.targets?.find((t) => t.id === target.id);
  c('ship stays a wreck, not scuttled', after?.boardingState === 'wreck' && after.hull > 0, after?.boardingState + ' hull ' + after?.hull);
  const receipt = (await gameState(page))?.pilots?.find((p) => p.account)?.account?.receipt ?? '';
  c('result says Team recovered', /Team recovered/.test(receipt), receipt);
  await page.shot('03-rescue-section-result');
  c('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { c('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, 'results.json');
