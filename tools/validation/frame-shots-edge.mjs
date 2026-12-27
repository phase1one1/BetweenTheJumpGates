// The framed story shots in a real build at 1280x720 (staging host frame-shots-host.mjs): a column that turns, a place, ships that leave by their own
// jump point, one ship hit by a beam, two named ships, an ordinary beat with a name; then a quake in flight and one in a room.
// Usage: node tools/validation/frame-shots-edge.mjs <port> [outDir] [clientDir, to reuse a build] [flight,quake]   (uses <port> and <port>+1)
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
import {BOT_HOOK, botInput, botOn} from './lib/bot.mjs';
const port = Number(process.argv[2]);
if (!port) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/frame-shots');
const root = process.argv[4] ? resolve(process.argv[4]) : await buildClient(join(outDir, 'client'));
const wanted = (process.argv[5] ?? 'flight,quake').split(',');
const secrets = [], checks = createChecks(secrets), c = checks.check;
const page = await launchEdge({name: 'frame-shots', outDir, width: 1280, height: 720, reducedMotion: false, hooks: [BOT_HOOK]});
const show = () => page.js(`JSON.stringify({live:document.body.classList.contains('beat-live'),bars:document.body.style.getPropertyValue('--beat'),beats:(globalThis.b5LastState?.missionBeats??[]).map(b=>b.id.split(':').at(-1)),names:[...document.querySelectorAll('.beat-name')].filter(e=>!e.hidden).map(e=>e.textContent),trauma:globalThis.b5WeaponFeel?.().scene?.trauma})`).then(JSON.parse);
async function scenario(name, run, port) {
  let staging;
  try {
    staging = await startStagingHost({script: 'tools/validation/frame-shots-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control-' + name), timeoutMs: 170000});// a busy PC starts it slowly
    secrets.push(...staging.secrets);
    c(name + ': joined', await joinAsPilot(page, staging.url, 'Shot check', {focus: false}));
    if (name === 'flight') { await page.mouseClick(640, 560); await sleep(400); await botOn(page, true); await botInput(page, {thrust: 0}); }
    const r = await staging.command('stage', {scenario: name});
    c(name + ': staged', r.outcome.ok, JSON.stringify(r.outcome));
    await run(staging);
  } catch (error) { c(name + ': script', false, String(error?.stack ?? error)); }
  finally { await botOn(page, false).catch(() => {}); staging?.stop(); }
}
const beat = async (id) => { for (let i = 0; i < 250; i++) { const s = await show(); if (s.beats.includes(id) && s.live) return true; await sleep(100); } return false; };
try {
  if (wanted.includes('flight')) await scenario('flight', async () => {
    await sleep(1500); await page.shot('00-before');
    for (const [id, times] of [['column', [1500, 5500]], ['place', [1800]], ['leave', [1300, 4200, 7500]], ['hit', [1000, 1900, 4500]], ['named', [2500]]]) {
      c(id + ': the beat is live', await beat(id));
      const from = Date.now();
      for (const [n, ms] of times.entries()) { await sleep(Math.max(0, ms - (Date.now() - from))); await page.shot(id + '-' + (n + 1)); }
      if (id === 'named') {
        const s = await show(); c('the focus ship has its name', s.names.length === 1, JSON.stringify(s.names));
        await page.js(`document.getElementById('space').dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW',bubbles:true}))`); await page.js(`document.getElementById('space').dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW',bubbles:true}))`);
        await sleep(700); const after = await show(); c('a flight key gives the view back at once', !after.live, JSON.stringify(after)); await page.shot('named-2-key');
      }
    }
    c('turned: the beat is live', await beat('turned')); await sleep(2500); await page.shot('turned-1');
  }, port);
  if (wanted.includes('quake')) await scenario('quake', async (host) => {
    let seen = 0; for (let i = 0; i < 150 && !seen; i++) { seen = await page.js(`document.getElementById('port').getAnimations().filter(a=>a.effect?.getKeyframes?.().length>8).length`); if (seen) await page.shot('quake-1'); else await sleep(60); }
    c('the quake shakes the room', seen > 0);
    const r = await host.command('fly'); c('in flight', r.outcome.ok, JSON.stringify(r.outcome));
    let peak = 0; for (let i = 0; i < 150 && !peak; i++) { const s = await show(); if (s.trauma > .2) peak = s.trauma; else await sleep(60); }
    c('the quake shakes the view', peak > .2, String(peak));
  }, port + 1);
  c('no page errors', page.errors.length === 0, page.errors.slice(0, 3).join(' | '));
} catch (error) { c('script', false, String(error?.stack ?? error)); }
await checks.finish(page, 'results.json');
