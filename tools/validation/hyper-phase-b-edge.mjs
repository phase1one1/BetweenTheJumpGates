// Headless Edge: hyperspace Phase B evidence (nav beacons, loot sites, Psi and Shadow sites, the Shadow sighting, the Outfitter card).
// Usage: node tools/validation/hyper-phase-b-edge.mjs <outDir> [port=3810]   (disposable staging host, never 2644)
import {launchEdge, createChecks, sleep} from './lib/edge.mjs';
import {buildClient, startStagingHost, joinAsPilot} from './lib/host.mjs';
import {mkdirSync, writeFileSync} from 'node:fs';
import {resolve, join} from 'node:path';
import {pathToFileURL} from 'node:url';
const outDir = resolve(process.argv[2] ?? '.tmp/phase-b'), port = Number(process.argv[3] ?? 3810);
mkdirSync(outDir, {recursive: true});
const checks = createChecks(), notes = {}, sheet = [];
let host, page;
const hud = () => page.js(`JSON.stringify({hyper:globalThis.b5LastState?.hyper&&{state:globalThis.b5LastState.hyper.state,zone:globalThis.b5LastState.hyper.zone?.id??globalThis.b5LastState.hyper.zone,nav:globalThis.b5LastState.hyper.nav&&{placed:globalThis.b5LastState.hyper.nav.placed,carried:globalThis.b5LastState.hyper.nav.carried,near:globalThis.b5LastState.hyper.nav.nearest&&globalThis.b5LastState.hyper.nav.nearest.distanceM},sites:globalThis.b5LastState.hyper.sites},txt:(document.querySelector('#hyperOverlay')?.innerText??'').slice(0,600)})`);
const shot = async (name, inSheet = false) => { await page.shot(name); if (inSheet) sheet.push(name); };
// Fly out of the site's radius and wait (up to ~15 s) for the sim to put the pilot back on the lane.
const leaveSite = async () => { for (let k = 0; k < 6; k++) { await host.command('away', {m: 4500}); await sleep(2500); const s = (await host.command('sites')).state; if (s && !s.fight) return s; } return (await host.command('sites')).state; };
const enterLane = async (label) => {
  await host.command('enter', {destination: 'gorash'});
  const ok = await page.waitFor(`globalThis.b5LastState?.hyper?.state==='lane'`, 90000);
  checks.check('in lane ' + label, ok); await sleep(2500); return ok;
};
try {
  const root = await buildClient(resolve(outDir, 'client'));
  host = await startStagingHost({script: 'tools/validation/hyper-phase-b-host.mjs', port, staticRoot: root, controlDir: resolve(outDir, 'control')});
  page = await launchEdge({name: 'hyper-phase-b', outDir, width: 1280, height: 720});
  checks.check('joined', await joinAsPilot(page, host.url, 'Phase B'));
  await sleep(1500);
  // 1. A real lane with the launcher fitted and five beacons; ride the beam, then press the real key.
  console.log('prep', JSON.stringify(await host.command('prep', {ambush: 'none', sites: 'loot', launcher: true, beacons: 5})));
  await enterLane('loot');
  await shot('f1-beam-ride', true);
  const before = await hud(); console.log('hud before', before);
  await page.tap('Equal', 150); await sleep(1200);
  const after = await hud(); console.log('hud after', after);
  notes.beaconHud = after;
  checks.check('= launches a beacon', (await host.command('where')).state?.beacons === 1);
  await shot('f2-beacon-launched', true);
  // The marker: leave the beacon behind and off to the side, looking back along the beam is not possible, so put it ahead of the ship.
  console.log('nearbeacon', JSON.stringify((await host.command('nearbeacon', {dx: 700, dy: 150, dz: -1400})).outcome)); await sleep(2500);
  await shot('f3-beacon-marker');
  // 2. A site contact on the HUD (far enough that only the sensor sees it), then close to its flank.
  console.log('sites', JSON.stringify((await host.command('sites')).outcome));
  console.log('flyto far', JSON.stringify((await host.command('flyto', {index: 0, dx: -2500, dz: -9000})).outcome)); await sleep(3000);
  await shot('f4-site-contact', true); notes.siteContactHud = await hud(); console.log('hud contact', notes.siteContactHud);
  // 3. Into the site world: the wreck, its guards and the boarding prompt.
  console.log('flyto near', JSON.stringify((await host.command('flyto', {index: 0, guarded: true, dz: -900})).outcome));
  const inSite = await page.waitFor(`!!globalThis.b5LastState?.hyper?.combat||!!globalThis.b5LastState?.hyper?.fight`, 20000);
  await sleep(3500);
  const st = (await host.command('ships')); console.log('ships', JSON.stringify(st.outcome), JSON.stringify(st.state));
  checks.check('arrived in a site world', st.state?.fight === true && st.state?.kind === 'site', JSON.stringify(st.state));
  await shot('f5-site-arrival', true);
  await leaveSite();
  await host.command('prep', {ambush: 'none', sites: 'loot'});
  console.log('flyto quiet', JSON.stringify((await host.command('flyto', {index: 0, guarded: false, dz: -900})).outcome)); await sleep(4000);
  console.log('wreck', JSON.stringify((await host.command('site', {id: 'wreck', dist: 230, dy: -40})).outcome)); await sleep(1500);
  await shot('f6-site-wreck', true);
  await host.command('site', {id: 'wreck', dist: 120, dy: -22}); await sleep(1200);
  await page.tap('KeyY', 120); await sleep(1500);
  notes.boardPrompt = await page.js(`JSON.stringify([...document.querySelectorAll('button,[role=button]')].map(e=>e.innerText).filter(t=>/board/i.test(t)).slice(0,5))`);
  console.log('board text', notes.boardPrompt);
  await shot('f7-boarding-prompt', true);
  // Back out to the lane (the site is spent).
  await leaveSite();
  const back = (await host.command('where')).state; console.log('after leaving', JSON.stringify(back));
  checks.check('back on the lane after the site', back?.hyper === true && back?.fight === false, JSON.stringify(back));
  await shot('f8-back-on-beam', true);
  // 4. A Psi Corps black-ops wing at a site.
  console.log('prep psi', JSON.stringify(await host.command('prep', {ambush: 'none', sites: 'psi'})));
  console.log('sites psi', JSON.stringify((await host.command('sites')).outcome).slice(0, 700));
  console.log('flyto psi', JSON.stringify((await host.command('flyto', {index: 0, dz: -900})).outcome)); await sleep(3500);
  const ps = await host.command('ships'); console.log('psi ships', JSON.stringify(ps.outcome));
  await host.command('site', {id: 'psi', dist: -110, dy: 4, dx: 10, yaw: Math.PI});
  for (let k = 0; k < 8; k++) { await sleep(100); await shot('g-psi-' + k); }
  await leaveSite();
  // 5. Outfitter ammo card (docked): leave hyperspace first with Shift+X.
  await page.send('Input.dispatchKeyEvent', {type: 'keyDown', key: 'X', code: 'KeyX', modifiers: 8, windowsVirtualKeyCode: 88, nativeVirtualKeyCode: 88});
  await page.send('Input.dispatchKeyEvent', {type: 'keyUp', key: 'X', code: 'KeyX', modifiers: 8, windowsVirtualKeyCode: 88, nativeVirtualKeyCode: 88});
  checks.check('left hyperspace', await page.waitFor(`!globalThis.b5LastState?.hyper`, 40000)); await sleep(2500);
  // 6. The Shadow vessel that flies over: a fresh lane, sighting forced on entry.
  console.log('prep shadow', JSON.stringify(await host.command('prep', {ambush: 'sighting', sites: null})));
  await host.command('enter', {destination: 'gorash'});
  await page.waitFor(`globalThis.b5LastState?.hyper?.state==='lane'`, 90000);
  for (let k = 0; k < 10; k++) {
    await sleep(2500);
    const s = await page.js(`JSON.stringify((globalThis.b5LastState?.traffic??[]).filter(t=>t.hullId==='shadow-vessel').map(t=>[t.x,t.y,t.z].map(Math.round)))`);
    console.log('sighting', k, s);
    await page.shot('h-sighting-' + String(k).padStart(2, '0'));
  }
  await sleep(500);
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { checks.check('script', false, String(error?.stack ?? error)); }
finally {
  if (sheet.length) {
    const cells = sheet.map((f) => `<figure><img src="${pathToFileURL(join(outDir, f + '.png')).href}"><figcaption>${f}</figcaption></figure>`).join('');
    writeFileSync(join(outDir, 'sheet.html'), `<style>body{margin:0;background:#111;color:#ccc;font:14px sans-serif;display:grid;grid-template-columns:repeat(3,640px);grid-auto-rows:360px}figure{margin:0;position:relative}img{width:640px;height:360px;display:block}figcaption{position:absolute;left:6px;top:4px;background:#000a;padding:1px 5px}</style>${cells}`);
    try { const s = await launchEdge({name: 'sheet', outDir, width: 1920, height: 1080}); await s.goto(pathToFileURL(join(outDir, 'sheet.html')).href); await sleep(1500); await s.shot('contact-sheet'); await s.close?.(); } catch (e) { console.log('sheet failed', String(e)); }
  }
  writeFileSync(join(outDir, 'notes.json'), JSON.stringify(notes, null, 1));
  await checks.finish(page, 'results.json').catch(() => {});
  await host?.stop();
}
