// Hyperspace client markers, blind-exit vortex and HUD overlap (owner 2026-12-05; plan hyperspace-rework-plan.md 3(5), 3(6), section 7).
// Staging host: hyper-board-host.mjs. The transmission rows are injected through the b5HyperOverride validation hook (the sim's hyper.transmission
// view is another agent's). Usage: node tools/validation/hyper-c-edge.mjs <outDir> [port=3780]
import {launchEdge, createChecks, sleep} from './lib/edge.mjs';
import {buildClient, startStagingHost, joinAsPilot} from './lib/host.mjs';
import {mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
const outDir = resolve(process.argv[2] ?? '.tmp/hyper-c'), port = Number(process.argv[3] ?? 3780);
mkdirSync(outDir, {recursive: true});
const checks = createChecks();
let host, page;
const setTransmission = (dx, dy, dz, stage, label) => page.js(`(()=>{const s=globalThis.b5LastState,p=s.pilots.find(q=>q.id===s.you)||s.pilots[0];
  globalThis.b5HyperOverride={transmission:{id:'s9.1',x:p.x+(${dx}),y:p.y+(${dy}),z:p.z+(${dz}),stage:'${stage}',label:${JSON.stringify(label)},distanceM:Math.abs(${dz})}};return [p.x,p.y,p.z]})()`);
const hud = () => page.js(`JSON.stringify({cue:(()=>{const e=document.getElementById('missionCue');return e&&!e.hidden?e.textContent:null})(),wp:(()=>{const e=document.getElementById('waypointCue');return e&&!e.hidden?e.textContent:null})()})`);
try {
  const root = await buildClient(resolve(outDir, 'client'));
  host = await startStagingHost({script: 'tools/validation/hyper-board-host.mjs', port, staticRoot: root, controlDir: resolve(outDir, 'control')});
  page = await launchEdge({name: 'hyper-c', outDir, width: 1280, height: 720, hooks: []});
  checks.check('joined', await joinAsPilot(page, host.url, 'Marker'));
  await sleep(1500);
  // HUD overlap in normal space, boarding panel open.
  await page.js(`document.getElementById('moreFlight').open=true;document.getElementById('flightLaw').open=true`);
  await sleep(500); await page.shot('00-normal-hud');
  console.log('rects', await page.js(`JSON.stringify([...['navCycle','openComms','flightLaw','moreFlight','openSettings'].map(id=>{const r=document.getElementById(id)?.getBoundingClientRect();return [id,r&&[r.left,r.top,r.right,r.bottom].map(Math.round)]}),['topbuttons',[...document.querySelectorAll('#hud button, header button')].filter(b=>/Settings|Fullscreen/.test(b.textContent)).map(b=>Math.round(b.getBoundingClientRect().bottom))],['weapons',(()=>{const e=[...document.querySelectorAll('#hud *')].find(x=>x.children.length===0&&/^Weapons & wing/.test(x.textContent));const r=e?.getBoundingClientRect();return r&&[r.left,r.top,r.right,r.bottom].map(Math.round)})()]])`));
  await host.command('prep', {ambush: 'none', sites: 'loot'});
  await host.command('enter', {destination: 'gorash'});
  checks.check('in lane', await page.waitFor(`globalThis.b5LastState?.hyper?.state==='lane'`, 90000));
  await sleep(3000);
  console.log('pos', await setTransmission(300, 80, 9000, 'transmission', 'Unidentified transmission'));
  await sleep(1200); await page.shot('01-transmission-far');
  console.log('hud far', await hud());
  await setTransmission(40, 10, 2500, 'distress', 'Automated distress signal · Raider hull');
  await sleep(1200); await page.shot('02-distress-near');
  console.log('hud near', await hud());
  await page.js(`globalThis.b5HyperOverride=undefined`);
  await page.js(`document.getElementById('space')?.focus()`);
  await page.js(`document.getElementById('space').dispatchEvent(new KeyboardEvent('keydown',{code:'KeyX',key:'X',shiftKey:true,bubbles:true}))`);
  for (const [i, ms] of [[3, 300], [4, 450], [5, 450]]) { await sleep(ms); await page.shot('0' + i + '-blind-exit'); }
  await sleep(2500); await page.shot('06-after-blind-exit');
  checks.check('left hyperspace', await page.waitFor(`!globalThis.b5LastState?.hyper`, 20000));
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { checks.check('script', false, String(error?.stack ?? error)); }
finally {
  try { await host?.stop(); } catch {}
  await checks.finish(page, resolve(outDir, 'results.json'));
}
