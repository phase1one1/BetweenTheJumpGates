// Headless Edge check for the ship-display changes: low-shield alarm state, own-ship hull damage and repair, White Star lead pip,
// reactor-breach warnings in the third-person view (no cockpit view exists any more).
// Usage: node tools/validation/ship-display-edge.mjs <basePort> [outDir]      (staging host script: ship-display-host.mjs)
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {gameState} from './lib/bot.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const port = Number(process.argv[2]);
if (!port) throw new Error('Pass a base port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/ship-display');
const secrets = [], checks = createChecks(secrets);
let page, staging;
const body = (expr) => page.js(expr);
try {
  page = await launchEdge({name: 'ship-display', outDir, width: 1280, height: 720});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/ship-display-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  checks.check('joined', await joinAsPilot(page, staging.url, 'Display review', {settleMs: 3000}));

  // Cockpit view is gone: no toggle label, no C binding in the help text, KeyC does nothing.
  await page.tap('KeyC'); await sleep(300);
  checks.check('no cockpit toggle or class', await body(`!document.getElementById('cameraLabel') && !document.body.classList.contains('cockpit-view') && !/cockpit/i.test(document.querySelector('.settings-guide')?.innerText??'')`));

  // 1. Low shields: alarm on at 20 %, held at 27 % (hysteresis), off at 50 %.
  await staging.command('lowShield'); await sleep(1500);
  checks.check('alarm on with low shields and full hull', await body(`document.body.hasAttribute('data-low-condition')`));
  await page.shot('01-alarm-low-shields');
  await staging.command('recover', {fraction: .27}); await sleep(1200);
  checks.check('alarm holds at 27 % (hysteresis)', await body(`document.body.hasAttribute('data-low-condition')`));
  await staging.command('recover', {fraction: .5}); await sleep(1200);
  checks.check('alarm off at 50 %', await body(`!document.body.hasAttribute('data-low-condition')`));

  // 3. Own ship damage: scars appear, stay, and clear on repair (rendered at 2x so the marks can be seen).
  await page.setViewport(1280, 720, false, 2);
  const drawn = () => body(`(()=>{const own=globalThis.b5LastState?.pilots?.find(p=>p.account);return globalThis.b5WeaponFeel?.().scene?.scorches?.[own?.id]??null;})()`);
  await staging.command('damage');
  let damaged;
  for (let i = 0; i < 60; i++) { await sleep(100); damaged = (await staging.command('where')).state; if (damaged?.scars >= 2) break; }
  await staging.command('ceaseFire');
  checks.check('hull scars recorded by the sim', damaged?.scars >= 2, JSON.stringify(damaged));
  await sleep(3500);
  const marks = await body(`globalThis.b5LastState?.pilots?.find(p=>p.account)?.hullScars?.length`);
  const stats = await drawn();
  checks.check('scars are in the snapshot the scene draws', marks >= 2, String(marks));
  checks.check('own ship has scorch decals drawn on its hull', stats?.decals >= 2, JSON.stringify(stats));
  await page.shot('03-own-ship-damaged');
  await staging.command('repair'); await sleep(2500);
  const after = await drawn();
  await page.shot('04-own-ship-repaired');
  checks.check('scars cleared after repair', (await body(`globalThis.b5LastState?.pilots?.find(p=>p.account)?.hullScars?.length??0`)) === 0 && (after?.decals ?? 0) === 0, JSON.stringify(after));
  await page.setViewport(1280, 720, false, 1);

  // 2. White Star pulse cannons: the lead pip follows the selected target although the primary is a beam.
  const ws = await staging.command('whiteStar'); await sleep(2500);
  checks.check('white star fit', ws.state?.loadout === 'white-star-ranger', JSON.stringify(ws.state));
  await page.js(`document.getElementById('space')?.focus()`);
  await page.tap('KeyY'); await sleep(900);
  const lead = () => body(`(()=>{const l=document.getElementById('leadPip'),r=document.getElementById('reticle');return {hidden:l?.hidden,reticleHidden:r?.hidden,at:l?.style.translate};})()`);
  let seen = await lead();
  for (let i = 0; i < 20 && seen.hidden !== false; i++) { await sleep(300); seen = await lead(); }
  checks.check('lead pip shown for the pulse cannons with a target selected', seen.hidden === false, JSON.stringify(seen));
  await page.shot('02-white-star-lead');

  // 4. Reactor breach in the third-person view: a wreck about to blow, then the own ship's defeat.
  await staging.command('blast');
  let warn;
  for (let i = 0; i < 20; i++) { await sleep(150); warn = await body(`(()=>{const w=document.getElementById('blastWarning');return w&&!w.hidden?w.innerText:null;})()`); if (warn) break; }
  checks.check('wreck blast warning shown in third person', !!warn, String(warn));
  await page.shot('05-blast-warning');
  await sleep(5000);
  await staging.command('raiders');
  let phase, shotTaken = false;
  for (let i = 0; i < 400 && !shotTaken; i++) {
    phase = await body(`document.body.dataset.pilotDefeat??null`);
    if (phase === 'alarm' || phase === 'critical') { await page.shot('06-defeat-' + phase); shotTaken = true; break; }
    await sleep(25);
  }
  const notice = await body(`(()=>{const n=document.getElementById('shipDefeatStatus');return {hidden:n.hidden,text:n.textContent,box:n.getBoundingClientRect().height>0};})()`);
  console.log('defeat notice', JSON.stringify(notice));
  checks.check('own-ship defeat banner caught in third person', shotTaken, String(phase));
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, 'results.json');
