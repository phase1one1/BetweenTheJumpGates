// Headless Edge (owner 2026-12-03): the Shipyard trade-in shows what you pay and the credit for your hull, warns when your fitted
// outfits would overfill the ship locker, and still allows that trade.
// Usage: node tools/validation/shipyard-trade-edge.mjs <port> [outDir]      (port from your assigned range; default outDir .tmp/shipyard-trade)
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/shipyard-trade');
const secrets = [], checks = createChecks(secrets);
let page, staging;
const text = (selector) => page.js(`document.querySelector(${JSON.stringify(selector)})?.innerText ?? null`);
// A given hull, or the first hull on sale here other than the active Meridian.
const inspect = (id) => page.js(`(()=>{const b=[...document.querySelectorAll('#serviceDesk button[aria-label^="Inspect "]')].find(x=>x.dataset.hull&&(${JSON.stringify(id??null)}?x.dataset.hull===${JSON.stringify(id??null)}:x.dataset.hull!=='meridian'));b?.click();return b?.dataset.hull??null;})()`);
const deskTop = () => page.js(`(()=>{const d=document.querySelector('.shipyard-checkout');d?.scrollIntoView({block:'center'});return !!d;})()`);
try {
  page = await launchEdge({name: 'shipyard-trade', outDir, width: 1280, height: 720});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/shipyard-trade-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  checks.check('joined', await joinAsPilot(page, staging.url, 'Trade review'));
  await staging.command('dock', {systemId: 'epsilon', siteId: 'station'});
  await staging.command('condition', {credits: 5000, hull: 0.75});
  checks.check('docked at Babylon 5', await page.waitFor(`!!globalThis.b5LastState?.pilots?.find(p=>p.account)?.docked`, 20000));
  await sleep(2000);
  await page.click('#portServices button[data-service="shipyard"]');
  checks.check('shipyard open', await page.waitForSelector('.shipyard-preview', 15000, {visible: true}));
  const hull = await inspect();
  checks.check('another hull listed', !!hull, hull);
  await sleep(600);await deskTop();await sleep(300);
  const preview = await text('.shipyard-preview');
  checks.check('button says what you pay', /Trade in .+ · pay \d+ cr/.test(preview ?? ''), preview?.slice(0, 300));
  checks.check('credit shown with condition', /Trade-in credit for your .+ · \d+ cr \(75% hull\)/.test(preview ?? ''));
  checks.check('no locker warning yet', !/over capacity/.test(preview ?? ''));
  await page.shot('01-trade-credit');

  checks.check('locker staged', true, JSON.stringify(await staging.command('fullLocker', {extraKg: 0})).slice(0, 200));
  await sleep(1500);
  await page.click('#portServices button[data-service="shipyard"]');await sleep(600);
  const small = await inspect('kestrel');
  checks.check('Kestrel listed', small==='kestrel', small);await sleep(600);await deskTop();await sleep(300);
  const warned = await text('.shipyard-preview');
  checks.check('locker warning shown', /Not enough locker space: .+ \d[\d,]* kg over capacity\. Make space first by moving items to Bonded Storage\./.test(warned ?? ''), warned?.slice(0, 400));
  checks.check('trade still enabled', await page.js(`[...document.querySelectorAll('.shipyard-preview button')].some(b=>/^Trade in/.test(b.innerText)&&!b.disabled)`));
  await page.shot('02-locker-warning');
  await page.js(`[...document.querySelectorAll('.shipyard-preview button')].find(b=>/^Trade in/.test(b.innerText))?.click()`);
  checks.check('traded hulls', await page.waitFor(`globalThis.b5LastState?.pilots?.find(p=>p.account)?.hullId==='kestrel'`, 15000));
  await sleep(800);
  const receipt = await page.js(`globalThis.b5LastState?.pilots?.find(p=>p.account)?.account?.receipt ?? ''`);
  checks.check('receipt says the locker is over', /over capacity/.test(receipt), receipt);
  await page.shot('03-after-trade');
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, 'results.json');
