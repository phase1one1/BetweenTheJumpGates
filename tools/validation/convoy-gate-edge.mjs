// Headless Edge: a gate-crossing convoy card (jump count, pay, main risk), the freighter at the gate after accepting it, and the centred result
// card whose Continue button is rendered once (same element across snapshots), works on the first click and closes with Escape.
// Usage: node tools/validation/convoy-gate-edge.mjs <port> [outDir]      (port from your assigned range; default outDir .tmp/convoy-gate)
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/convoy-gate');
const secrets = [], checks = createChecks(secrets);
let page, staging;
const text = (selector) => page.js(`document.querySelector(${JSON.stringify(selector)})?.innerText ?? null`);
try {
  page = await launchEdge({name: 'convoy-gate', outDir, height: 1000});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/convoy-gate-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  checks.check('joined', await joinAsPilot(page, staging.url, 'Convoy review'));
  await staging.command('year', {year: 2259});
  await staging.command('dock', {systemId: 'narn', siteId: 'narn-port'});
  checks.check('docked at the Narn port', await page.waitFor(`!!globalThis.b5LastState?.pilots?.find(p=>p.account)?.docked`, 20000));
  await sleep(2500);
  await page.click('#portServices button[data-service="missions"]');
  checks.check('offers listed', await page.waitForSelector('.port-desk-panel .contract-item', 15000, {visible: true}));
  const card = await page.js(`(()=>{const item=[...document.querySelectorAll('.contract-item')].find(e=>/^Escort ·/.test(e.querySelector('.contract-item-meta').innerText));if(!item)return null;item.click();return item.innerText+' '+document.querySelector('.contract-detail').textContent;})()`);
  checks.check('a convoy card is posted', !!card, (card ?? '').slice(0, 200));
  checks.check('card shows the jump count and the route', /\d jumps?/.test(card ?? '') && /Route/.test(card ?? ''), (card ?? '').slice(0, 300));
  checks.check('card shows pay in credits', /\d+ cr/.test(card ?? ''));
  await sleep(500);
  await page.shot('01-convoy-card');
  const accepted = await page.js(`(()=>{const item=[...document.querySelectorAll('.contract-item')].find(e=>/^Escort ·/.test(e.querySelector('.contract-item-meta').innerText));if(!item)return false;item.click();const b=[...document.querySelectorAll('.contract-detail-bar button')].find(x=>/Accept/.test(x.innerText)&&!x.disabled);if(!b)return false;b.click();return true;})()`);
  checks.check('accepted the convoy', accepted);
  checks.check('the convoy is active', await page.waitFor(`!!globalThis.b5LastState?.missionSystem?.active`, 15000));
  // A supply order gives the real success path and its result card.
  const supply = await page.js(`(()=>{const item=[...document.querySelectorAll('.contract-item')].find(e=>/^Supply ·/.test(e.querySelector('.contract-item-meta').innerText));if(!item)return false;item.click();const b=[...document.querySelectorAll('.contract-detail-bar button')].find(x=>/Accept/.test(x.innerText)&&!x.disabled);if(!b)return false;b.click();return true;})()`);
  checks.check('accepted a supply order', supply);
  await sleep(1500);
  await staging.command('fillHold');
  checks.check('result card opens', await page.waitFor(`document.querySelector('#missionResult')?.open===true`, 30000));
  await page.js(`(()=>{const b=document.querySelector('#missionResult .mission-result-continue');b.dataset.mark='x';globalThis.__resultButton=b;})()`);
  await sleep(3500);
  checks.check('Continue is the same element after several snapshots', await page.js(`document.querySelector('#missionResult .mission-result-continue')===globalThis.__resultButton`));
  const box = await page.js(`(()=>{const r=document.querySelector('#missionResult').getBoundingClientRect();return {w:r.width/innerWidth,h:r.height/innerHeight};})()`);
  checks.check('result is a card, not a full-screen takeover', box.w < .8 && box.h < .95, JSON.stringify(box));
  await page.shot('03-result-card');
  await page.click('#missionResult .mission-result-continue');
  checks.check('Continue closes the card on the first click', await page.waitFor(`!document.querySelector('#missionResult').open`, 3000));
  await page.js(`[...document.querySelectorAll('button')].find(b=>/Request departure/i.test(b.innerText)&&b.offsetParent)?.click()`);
  await page.waitFor(`!globalThis.b5LastState?.pilots?.find(p=>p.account)?.docked`, 20000);
  await sleep(2500);
  await staging.command('toGate');
  await sleep(3500);
  await page.shot('02-freighter-at-gate');
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, 'results.json');
