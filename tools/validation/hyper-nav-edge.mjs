// Headless Edge: hyperspace navigation (edge chevron, radar blips, site markers, picking a site with V/Y, entering it).
// Usage: node tools/validation/hyper-nav-edge.mjs <outDir> [port=3810]   (disposable staging host, never 2644)
import {launchEdge, createChecks, sleep} from './lib/edge.mjs';
import {buildClient, startStagingHost, joinAsPilot} from './lib/host.mjs';
import {mkdirSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const outDir = resolve(process.argv[2] ?? '.tmp/hyper-nav'), port = Number(process.argv[3] ?? 3810);
mkdirSync(outDir, {recursive: true});
const checks = createChecks(), notes = {};
let host, page;
const text = (sel) => page.js(`document.querySelector(${JSON.stringify(sel)})?.innerText ?? null`);
const state = () => page.js(`JSON.stringify({zone:globalThis.b5LastState?.hyper?.zone?.id,sites:globalThis.b5LastState?.hyper?.sites?.map(s=>[s.id,s.distanceM]),chev:(()=>{const c=document.querySelector('.hyper-chevron');return c&&{hidden:c.hidden,left:c.style.left,top:c.style.top,rot:c.style.transform}})(),wp:document.querySelector('#waypointCue')?.hidden===false?document.querySelector('#waypointCue').innerText:null,objective:document.querySelector('#objective')?.innerText})`);
try {
  const root = await buildClient(resolve(outDir, 'client'));
  host = await startStagingHost({script: 'tools/validation/hyper-phase-b-host.mjs', port, staticRoot: root, controlDir: resolve(outDir, 'control')});
  page = await launchEdge({name: 'hyper-nav', outDir, width: 1280, height: 720});
  checks.check('joined', await joinAsPilot(page, host.url, 'Nav check'));
  await sleep(1500);
  await host.command('prep', {ambush: 'none', sites: 'loot', launcher: true, beacons: 5});
  await host.command('enter', {destination: 'gorash'});
  checks.check('in lane', await page.waitFor(`globalThis.b5LastState?.hyper?.state==='lane'`, 90000)); await sleep(2500);
  const sites = (await host.command('sites')).outcome.result; const near = sites.find(s => s.state === 'new');
  console.log('first sites', JSON.stringify(sites.slice(0, 3)));
  // Lane, nothing around but the beam: no asteroids, no planet (frame 1).
  await page.shot('n1-lane-clean'); console.log('n1', await state());
  // Beam off screen to the side, in Clear: the chevron.
  await host.command('lat', {x: -2500, y: -300}); await sleep(2500);
  await page.shot('n2-chevron-clear'); notes.clear = await state(); console.log('clear', notes.clear);
  await page.tap('Equal', 150); await sleep(800);
  await host.command('lat', {x: -2200, y: 1800}); await sleep(2500);
  await page.shot('n3-radar-blips-beacon'); console.log('blips', await state());
  // Lost: far off the beam.
  await host.command('lat', {x: 0, y: -12500}); await sleep(3000);
  await page.shot('n4-chevron-lost'); notes.lost = await state(); console.log('lost', notes.lost);
  // Put the ship a few km from the nearest site, cycle with V and look at the marker; then pick with Y.
  console.log('flyto', JSON.stringify((await host.command('flyto', {index: 0, dx: 1800, dy: 200, dz: -3500})).outcome)); await sleep(3000);
  await page.shot('n5-site-marker');
  await page.tap('KeyV', 120); await sleep(1500);
  await page.shot('n6-site-picked-v'); notes.v = await state(); console.log('after V', notes.v);
  await page.tap('KeyV', 120); await sleep(600); await page.tap('KeyV', 120); await sleep(600);
  await page.tap('KeyY', 120); await sleep(1500);
  await page.shot('n7-site-picked-y'); notes.y = await state(); console.log('after Y', notes.y);
  // Enter the near site: the sim moves the ship into the site world, which has no scenery.
  await host.command('flyto', {index: 0, dz: -1900});
  const inSite = await page.waitFor(`!!globalThis.b5LastState?.hyper?.combat`, 20000);
  checks.check('entered the site', inSite); await sleep(3000);
  await page.shot('n8-site-world');
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { checks.check('script', false, String(error?.stack ?? error)); }
finally {
  writeFileSync(resolve(outDir, 'notes.json'), JSON.stringify(notes, null, 1));
  await checks.finish(page, 'results.json').catch(() => {});
  await host?.stop();
}
