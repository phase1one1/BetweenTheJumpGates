// Headless Edge evidence for hyperspace parity (owner 2026-12-05): labelled orbs and site contact on the lane, a ship targeted in a site world
// with its target card and target view (no black box). Staging host: hyper-phase-b-host.mjs. Usage: node tools/validation/hyper-parity-edge.mjs <outDir> [port=4100]
import {launchEdge, createChecks, sleep} from './lib/edge.mjs';
import {buildClient, startStagingHost, joinAsPilot} from './lib/host.mjs';
import {mkdirSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const outDir = resolve(process.argv[2] ?? '.tmp/hyper-parity'), port = Number(process.argv[3] ?? 4100);
mkdirSync(outDir, {recursive: true});
const checks = createChecks(), notes = {};
let host, page;
const hud = () => page.js(`JSON.stringify({status:document.getElementById('targetStatus')?.textContent,card:document.getElementById('targetCard')?.innerText?.slice(0,160),cardHidden:document.getElementById('targetCard')?.hidden,viewLabel:!document.getElementById('targetViewLabel')?.hidden})`);
try {
  const root = await buildClient(resolve(outDir, 'client'));
  host = await startStagingHost({script: 'tools/validation/hyper-phase-b-host.mjs', port, staticRoot: root, controlDir: resolve(outDir, 'control')});
  page = await launchEdge({name: 'hyper-parity', outDir, width: 1280, height: 720});
  checks.check('joined', await joinAsPilot(page, host.url, 'Parity'));
  await sleep(1500);
  await host.command('prep', {ambush: 'none', sites: 'loot'});
  await host.command('enter', {destination: 'gorash'});
  checks.check('in lane', await page.waitFor(`globalThis.b5LastState?.hyper?.state==='lane'`, 90000));
  await sleep(2500);
  await page.shot('a0-beam-orbs'); await sleep(9000); await page.shot('a1-beam-orbs-later');
  // 1. The orbs: a site contact in sensor reach (name plate) and the route's waypoint orbs (every one named).
  console.log('flyto far', JSON.stringify((await host.command('flyto', {index: 0, dx: -1800, dz: -6000})).outcome)); await sleep(3000);
  await page.shot('a-lane-site-contact');
  notes.laneHud = JSON.parse(await hud());
  // Y is "ship in sight": on the lane it must not pick a site (sites are U / V).
  await page.tap('KeyY', 120); await sleep(800);
  notes.laneY = JSON.parse(await hud());
  // 2. Into the site world: the wreck and its guards; select a ship with the real keys.
  console.log('flyto near', JSON.stringify((await host.command('flyto', {index: 0, guarded: true, dz: -900})).outcome));
  checks.check('in a site world', await page.waitFor(`!!globalThis.b5LastState?.hyper?.combat?.active`, 30000));
  await sleep(2500);
  console.log('wreck', JSON.stringify((await host.command('site', {id: 'wreck', dist: 260, dy: -30})).outcome)); await sleep(1500);
  await page.tap('Tab', 120); await sleep(900);
  notes.afterTab = JSON.parse(await hud());
  await page.shot('b-ship-targeted');
  await page.js(`document.getElementById('space').focus()`);
  await page.tap('KeyC', 120); await sleep(2500);
  notes.cStatus = await page.js(`document.getElementById('targetStatus')?.textContent`);
  notes.afterC = JSON.parse(await hud());
  await page.shot('c-target-view');
  checks.check('a ship is targeted in hyperspace', /m\b/.test(notes.afterTab.card ?? '') && notes.afterTab.cardHidden === false, JSON.stringify(notes.afterTab));
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { checks.check('script', false, String(error?.stack ?? error)); }
finally {
  writeFileSync(resolve(outDir, 'notes.json'), JSON.stringify(notes, null, 1));
  try { await host?.stop(); } catch {}
  await checks.finish(page, resolve(outDir, 'results.json'));
}
