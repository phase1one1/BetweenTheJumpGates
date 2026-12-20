// Headless Edge check of the music director in a real client build: quiet space while flying, battle on the next bar
// when a hostile engages, quiet again about 8 s after it withdraws. Audio is muted and the stage is silent in
// automation, so the check reads the director through globalThis.b5Music() (music/music-player.js).
// With --frames it then measures frame times in flight with music off, rejoins with the test-only ?music=1 switch (the
// engine runs under automation; the stage stays silent) and measures again.
// Usage: node tools/validation/music-director-edge.mjs <port> [outDir] [--frames]    (ports port..port+9; builds the client into outDir/client)
import {join, resolve} from 'node:path';
import {writeFileSync} from 'node:fs';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const port = Number(process.argv[2]);
if (!port) throw new Error('Pass a port from your assigned range.');
const frames = process.argv.includes('--frames');
const outDir = resolve(process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : '.tmp/music-director');
const secrets = [], checks = createChecks(secrets), c = checks.check;
const root = await buildClient(join(outDir, 'client'));
let staging, page;
const timeline = [];
try {
  staging = await startStagingHost({script: 'tools/validation/music-director-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  page = await launchEdge({name: 'music-director', outDir, width: 1280, height: 720, extraArgs: frames ? ['--autoplay-policy=no-user-gesture-required'] : []});
  const music = async (label) => { const m = await page.js('JSON.stringify(globalThis.b5Music?.() ?? null)'); const v = JSON.parse(m); timeline.push({label, t: Date.now(), cue: v?.cue, intensity: v?.intensity, silent: v?.silent}); console.log(label, v?.cue, v?.intensity, 'silent', v?.silent); return v; };
  c('joined', await joinAsPilot(page, staging.url, 'Apollo', {focus: false}));
  await sleep(1500);
  const before = await music('flying');
  c('quiet space while flying', before?.cue === 'quiet.earth', JSON.stringify(before?.history));
  c('silent stage in automation (no engine)', before?.silent === true && before?.engine === null);
  const engaged = await staging.command('engage');
  c('hostile engages', engaged.outcome.ok, JSON.stringify(engaged.outcome));
  await sleep(1500);
  const warning = await page.js(`document.getElementById('combatWarning')?.textContent ?? ''`);
  const battle = await music('engaged');
  c('battle when the hostile engages', battle?.cue === 'battle' && battle.intensity >= 1, 'warning: ' + warning);
  c('calm requested', (await staging.command('calm')).outcome.ok);
  await sleep(4000);
  const holding = await music('4 s after');
  c('battle holds just after the threat ends', holding?.cue === 'battle');
  await sleep(6500);
  const after = await music('10.5 s after');
  c('quiet space again after the calm delay', after?.cue === 'quiet.earth', JSON.stringify(after?.history));
  // Cue changes only (intensity steps within battle are not cue changes): quiet, battle, quiet.
  const cueChanges = (after?.history ?? []).filter((h, i, all) => i === 0 || h.cue !== all[i - 1].cue).map((h) => h.cue);
  c('cue changes quiet, battle, quiet (no flapping)', JSON.stringify(cueChanges) === JSON.stringify(['quiet.earth', 'battle', 'quiet.earth']), JSON.stringify(cueChanges));
  console.log('history', JSON.stringify(after?.history));
  if (frames) {
    const measure = 'new Promise(r=>{const t=[];let l=performance.now();const end=l+15000;const f=n=>{t.push(n-l);l=n;if(n<end)requestAnimationFrame(f);else{t.sort((a,b)=>a-b);r({count:t.length,median:t[t.length>>1],p95:t[Math.floor(t.length*.95)]});}};requestAnimationFrame(f);})';
    const off = await page.js(measure);
    // The frame benchmark measures the Original sequencer's note and pump counters.
    await page.js("localStorage.setItem('epsilon.soundtrack','original')");
    // A fresh document (about:blank first: a hash-only change would not reload); the switch goes in the hash when the URL has one.
    await page.goto('about:blank'); await sleep(500);
    const forcedUrl = staging.url.includes('#') ? staging.url + '&music=1' : staging.url + (staging.url.includes('?') ? '&' : '?') + 'music=1';
    c('rejoined with music=1', await joinAsPilot(page, forcedUrl, 'Apollo Two', {focus: false}));
    c('music player present after rejoin', await page.waitFor('!!globalThis.b5Music?.()?.engine', 20000), await page.js('JSON.stringify({music:globalThis.b5Music?.()??null,url:location.search.replace(/invite=[^&]+/,"invite=x"),audio:typeof globalThis.b5WeaponFeel})'));
    await sleep(3000);
    const live = await music('music=1');
    c('engine runs in game under the switch (stage still silent)', live?.engine?.scheduled > 0 && live?.engine?.late === 0, JSON.stringify(live?.engine ? {scheduled: live.engine.scheduled, voices: live.engine.voices, late: live.engine.late, pumpMs: live.engine.maxPumpMs} : live));
    const on = await page.js(measure);
    const after2 = await music('music=1 after');
    c('in-game frame time with music within 10% of without (median)', on.median <= off.median * 1.1 + .5, 'off ' + JSON.stringify(off) + ' on ' + JSON.stringify(on) + ' mean pump ' + (after2.engine.pumpMs / after2.engine.pumps).toFixed(2) + ' ms');
  }
} catch (e) { c('script', false, e.stack ?? e.message); }
finally { staging?.stop(); writeFileSync(join(outDir, 'timeline.json'), JSON.stringify(timeline, null, 1)); }
await checks.finish(page, 'results.json');
