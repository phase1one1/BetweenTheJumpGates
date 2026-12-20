// Headless Edge: hyperspace Phase A evidence. Frames: undock/gate/idle ride/zones/Shift+X/arrival, plus shots far down the lane.
// Usage: node tools/validation/hyper-phase-a-edge.mjs <outDir> [port=3810]   (disposable staging host, never 2644)
import {launchEdge, createChecks, sleep} from './lib/edge.mjs';
import {buildClient, startStagingHost, joinAsPilot} from './lib/host.mjs';
import {mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
const outDir = resolve(process.argv[2] ?? '.tmp/phase-a'), port = Number(process.argv[3] ?? 3810);
mkdirSync(outDir, {recursive: true});
const checks = createChecks();
let host, page;
try {
  const root = await buildClient(resolve(outDir, 'client'));
  host = await startStagingHost({script: 'tools/validation/hyper-fixes-host.mjs', port, staticRoot: root, controlDir: resolve(outDir, 'control')});
  page = await launchEdge({name: 'hyper-phase-a', outDir, width: 1280, height: 720});
  await page.goto(host.url);
  checks.check('joined', await joinAsPilot(page, host.url, 'Phase A'));
  await sleep(1500); await page.shot('c01-undocked');
  const entered = await host.command('enter', {destination: 'minbar'});
  console.log('enter', JSON.stringify(entered));
  const inLane = await page.waitFor(`globalThis.b5LastState?.hyper?.state==='lane'`, 90000);
  checks.check('in lane', inLane); await page.shot('c02-gate-lane-entry');
  await sleep(3000);
  await sleep(500);
  const v0 = (await host.command('offset', {x: 0})).state; // snap on the beam, then watch it move with no input
  await sleep(500);
  const s1 = (await host.command('offset', {x: 0})).state; await sleep(6000);
  const s2 = (await host.command('offset', {x: 0})).state;
  console.log('idle ride', JSON.stringify([s1, s2]));
  const moved = ((s2.s + s2.carry) - (s1.s + s1.carry));
  checks.check('idle ship moves along the beam', moved > 0, 'milli moved ' + moved);
  await page.shot('c03-idle-ride');
  // (a) shots far down a long lane
  await host.command('seek', {milli: 3600});
  await sleep(8000); await host.command('offset', {x: 0});
  await page.send('Input.dispatchKeyEvent', {type: 'keyDown', key: 'k', code: 'KeyK', windowsVirtualKeyCode: 75, nativeVirtualKeyCode: 75});
  await sleep(1200); await page.shot('a-shots-far-1'); await sleep(900); await page.shot('a-shots-far-2');
  await page.send('Input.dispatchKeyEvent', {type: 'keyUp', key: 'k', code: 'KeyK', windowsVirtualKeyCode: 75, nativeVirtualKeyCode: 75});
  console.log('far', JSON.stringify((await host.command('where')).state));
  const zones = [['clear', 2000], ['fading', 7000], ['lost', 13000], ['edge', 18000]];
  for (const [name, x] of zones) {
    await host.command('offset', {x}); await sleep(2500);
    const hud = await page.js(`JSON.stringify({zone:globalThis.b5LastState?.hyper?.zone,txt:document.querySelector('#hyperOverlay')?.innerText})`);
    console.log(name, hud);
    await page.shot('b-zone-' + name);
    if (name === 'fading') await page.shot('c04-drift-fading');
  }
  // Back to Fading, then a real Shift+X.
  await host.command('offset', {x: 7000}); await sleep(2000);
  const before = (await host.command('offset', {x: 7000})).state;
  await page.send('Input.dispatchKeyEvent', {type: 'keyDown', key: 'X', code: 'KeyX', modifiers: 8, windowsVirtualKeyCode: 88, nativeVirtualKeyCode: 88});
  await page.send('Input.dispatchKeyEvent', {type: 'keyUp', key: 'X', code: 'KeyX', modifiers: 8, windowsVirtualKeyCode: 88, nativeVirtualKeyCode: 88});
  await sleep(400); await page.shot('c05-shift-x');
  const out = await page.waitFor(`!globalThis.b5LastState?.hyper`, 30000);
  checks.check('Shift+X leaves hyperspace', out);
  await sleep(2500);
  const after = (await host.command('where')).state;
  console.log('before', JSON.stringify(before), 'after', JSON.stringify(after));
  await page.shot('c06-arrival');
  checks.check('arrived in a system', !!after?.sys && !after.hyper);
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} finally {
  await checks.finish(page, 'results.json').catch(() => {});
  await host?.stop();
}
