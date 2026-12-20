// Headless Edge: the beacon launcher fits the scanner slot, the Shipyard mount list has no nav mount, beacon ammo is bought. Usage: node ... <outDir> [port=3940]
import {launchEdge, createChecks, sleep} from './lib/edge.mjs';
import {buildClient, startStagingHost, joinAsPilot, setTestMode} from './lib/host.mjs';
import {mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
const outDir = resolve(process.argv[2] ?? '.tmp/beacon-slot'), port = Number(process.argv[3] ?? 3940);
mkdirSync(outDir, {recursive: true});
const checks = createChecks(), c = checks.check;
let host, page;
const tab = (name) => page.js(`(()=>{const b=[...document.querySelectorAll('.outfitter-source-tabs [role=tab]')].find(b=>b.innerText.trim()===${JSON.stringify(name)});if(b){b.click();return true;}return false;})()`);
try {
  const root = await buildClient(resolve(outDir, 'client-outfitter'));
  host = await startStagingHost({script: 'tools/validation/hyper-phase-b-host.mjs', port, staticRoot: root, controlDir: resolve(outDir, 'control-outfitter')});
  page = await launchEdge({name: 'beacon-slot', outDir, width: 1280, height: 720});
  c('launched', await joinAsPilot(page, host.url, 'Phase B', {settleMs: 2000, focus: false}));
  console.log('credits', JSON.stringify(await host.command('prep', {credits: 2000}))); await sleep(800);
  c('dock', await page.clickText('Request docking'));
  await page.waitFor(`[...document.querySelectorAll('button')].some(b=>b.offsetParent&&b.innerText.trim().startsWith('Outfitter'))`, 30000);
  c('open Outfitter', await page.clickText('Outfitter'));
  c('ship view', await page.waitForSelector('.ship-stage', 20000)); await sleep(1000);
  await page.shot('o0-ship-view');console.log('slots', await page.js(`JSON.stringify([...document.querySelectorAll('[data-mount-slot]')].map(e=>e.dataset.mountSlot))`));
  const slotHit = await page.click('[data-mount-slot=scanner]'); await sleep(500);
  console.log('nav slot click', slotHit);
  await tab('Dealer'); await sleep(400);
  console.log('tiles', await page.js(`JSON.stringify([...document.querySelectorAll('.outfitter-catalog .eq-tile')].map(e=>e.dataset.itemId))`));
  c('launcher tile', await page.click('.outfitter-catalog .eq-tile[data-item-id="navBeaconLauncher"]')); await sleep(600);
  await page.shot('o1-launcher-card');
  c('buy launcher', await page.click('#eq-inspector-dealer [data-action=buy]')); await sleep(1500);
  await page.click('.outfitter-slot-filter button'); await sleep(300); await tab('Dealer'); await sleep(300);
  console.log('tiles2', await page.js(`JSON.stringify([...document.querySelectorAll('.outfitter-catalog .eq-tile')].map(e=>e.dataset.itemId))`));
  c('beacon ammo tile', await page.click('.outfitter-catalog .eq-tile[data-item-id="navBeacon"]')); await sleep(900);
  const info = await page.js(`(()=>{const i=document.querySelector('#eq-inspector-dealer');const b=i?.querySelector('[data-action=buy-beacons]');return {text:i?.innerText.split(String.fromCharCode(10)).join(' | ').slice(0,500),button:b?.innerText,disabled:b?.disabled};})()`);
  console.log('ammo card', JSON.stringify(info));
  await page.js(`document.querySelector('#eq-inspector-dealer')?.scrollIntoView({block:'center'})`); await sleep(400);
  await page.shot('o2-beacon-ammo-card');
  c('buy beacons', await page.click('#eq-inspector-dealer [data-action=buy-beacons]')); await sleep(1500);
  await page.shot('o3-after-buy');
  console.log('reserve', await page.js(`JSON.stringify(globalThis.b5LastState?.pilots?.find(x=>x.account)?.account?.ammoReserve)`));
  c('no page errors', page.errors.length === 0, page.errors[0]);
} catch (e) { c('script', false, String(e?.stack ?? e)); }
finally { await checks.finish(page, 'results-beacon-slot.json').catch(() => {}); await host?.stop(); }
