// Headless Edge check of the cinematic client (beat presenter, look key, capital death shake) on the sanctuary set piece (ch2-twilight 2.3).
// The server half (state.missionBeats) is not merged yet, so a page hook injects a beat into each snapshot the client receives; everything else is the real
// client and sim. Moments: the beat live, the look key held, the beat skipped, the capital ship's real death. Usage: node tools/validation/cinematic-edge.mjs <port> [outDir]
import {join, resolve} from 'node:path';
import {writeFileSync} from 'node:fs';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
import {startFilmstrip} from './lib/filmstrip.mjs';

const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/cinematic'), secrets = [], checks = createChecks(secrets);
let page, staging, film;
const HOOK = `Object.defineProperty(globalThis,'b5LastState',{configurable:true,get(){return this.__s},set(v){if(v&&window.__beats)v.missionBeats=window.__beats;this.__s=v;}});`;
const status = async () => (await staging.command('status'))?.outcome?.result;
const probe = () => page.js(`JSON.stringify({live:document.body.classList.contains('beat-live'),beat:getComputedStyle(document.body).getPropertyValue('--beat'),bars:[...document.querySelectorAll('.beat-bar')].map(b=>Math.round(b.getBoundingClientRect().height*(1-0))+':'+Math.round(b.getBoundingClientRect().top)),line:document.querySelector('#flightRadio[data-source=beat]')&&!document.querySelector('#flightRadio[data-source=beat]').hidden?document.querySelector('#flightRadio[data-source=beat]').innerText.split(String.fromCharCode(10)).join(' | '):null,pointer:document.getElementById('beatPointer')&&!document.getElementById('beatPointer').hidden,hail:!!document.querySelector('#flightRadio:not([data-source=beat])')&&!document.querySelector('#flightRadio:not([data-source=beat])').hidden,yaw:globalThis.b5LastState?.pilots?.find(p=>p.account)?.yaw})`).then(JSON.parse);
try {
  page = await launchEdge({name: 'cinematic', outDir, width: 1280, height: 720, hooks: [HOOK]});
  film = await startFilmstrip(page, {outDir: join(outDir, 'filmstrips'), secrets});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/cinematic-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  checks.check('joined', await joinAsPilot(page, staging.url, 'Cine run'));
  const started = (await staging.command('start', {bounty: false}))?.outcome?.result;
  checks.check('mission staged', started?.ok === true, JSON.stringify(started));
  await sleep(2500);
  let injected = false, died = false, results = {}, warshipSeen = false;
  for (let i = 0; i < 720; i++) {
    await sleep(1000);
    const s = await status(); if (!s) continue;
    if (s.warship && !s.warship.destroyed) warshipSeen = true;
    if (s.warship && !injected && !s.warship.destroyed) {
      injected = true;
      await page.js(`window.__beats=[{id:'beat-warship',focus:{entityIds:[${JSON.stringify(s.warship.id)}],x:${s.warship.x},y:${s.warship.y},z:${s.warship.z}},seconds:7,cue:'critical',line:{speaker:'Ivanova',text:'Warship at the gate. Somebody tell me this is a drill.'},expiresAt:Date.now()+12000}]`);
      await sleep(400); film.moment('beat starts');
      await sleep(2200); results.mid = await probe(); await page.shot('beat-mid');
      await page.keyDown('Semicolon'); await sleep(1200); results.look = await probe(); await page.shot('look-held'); await page.keyUp('Semicolon');
      await sleep(600); await page.tap('KeyW', 120); await sleep(900); results.skipped = await probe();
      await sleep(1500); results.after = await probe(); await page.shot('after-skip');
      console.log(JSON.stringify(results));
    }
    if (warshipSeen && s.warship?.destroyed && !died) { died = true; film.moment('capital death'); await sleep(900); await page.shot('death-1'); await sleep(1500); await page.shot('death-2'); await sleep(2500); await page.shot('death-3'); break; }
    if (i % 30 === 0) console.log(JSON.stringify({t: s.t, node: s.node, warship: s.warship?.pool}));
  }
  const wf = await page.js(`JSON.stringify(globalThis.__shakeLog??null)`);
  checks.check('a beat was injected', injected);
  checks.check('bars and fade during the beat', results.mid?.live === true && Number(results.mid.beat) > .8 && results.mid.bars.length === 2, JSON.stringify(results.mid));
  checks.check('the canon line showed', !!results.mid?.line, JSON.stringify(results.mid?.line));
  checks.check('the look pointer showed', results.mid?.pointer === true || results.look?.pointer === true, JSON.stringify([results.mid?.pointer, results.look?.pointer]));
  checks.check('a flight key skipped the beat', results.skipped?.live === false, JSON.stringify(results.skipped));
  checks.check('the HUD returned', results.after?.live === false && Number(results.after.beat || 0) === 0, JSON.stringify(results.after));
  checks.check('the capital ship died on screen', died);
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
  writeFileSync(join(outDir, 'probe.json'), JSON.stringify(results, null, 1));
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, 'results.json');
