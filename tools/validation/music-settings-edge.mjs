// Headless Edge check of both soundtracks. The recorded kit loads on switching to Original and
// sampled notes play in flight, and Settings has a Music slider that scales only the music bus, live, and persists.
// Joins with the test-only ?music=1 switch (the engine runs under automation; the stage stays silent, so nothing is
// heard). Reads globalThis.b5Music() and globalThis.b5WeaponFeel().audio.buses.
// Usage: node tools/validation/music-settings-edge.mjs <port> [outDir]    (ports port..port+9; builds into outDir/client)
import {join, resolve} from 'node:path';
import {writeFileSync} from 'node:fs';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const port = Number(process.argv[2]);
if (!port) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/music-settings');
const secrets = [], checks = createChecks(secrets), c = checks.check;
const root = await buildClient(join(outDir, 'client'));
let staging, page;
const evidence = {};
try {
  staging = await startStagingHost({script: 'tools/validation/music-director-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  page = await launchEdge({name: 'music-settings', outDir, width: 1280, height: 720, extraArgs: ['--autoplay-policy=no-user-gesture-required']});
  const music = async () => JSON.parse(await page.js('JSON.stringify(globalThis.b5Music?.() ?? null)'));
  const buses = async () => JSON.parse(await page.js('JSON.stringify(globalThis.b5WeaponFeel?.()?.audio?.buses ?? null)'));
  const url = staging.url.includes('#') ? staging.url + '&music=1' : staging.url + (staging.url.includes('?') ? '&' : '?') + 'music=1';
  c('joined with music=1', await joinAsPilot(page, url, 'Apollo', {focus: false}));
  const selectScore=async name=>page.js(`(()=>{const s=document.querySelector('#soundtrack');s.value=${JSON.stringify(name)};s.dispatchEvent(new Event('change',{bubbles:true}));return s.value;})()`);
  const playing=()=>page.waitFor('!!globalThis.b5Music?.()?.recorded?.track',20000);
  const heard=await playing();
  const initial=evidence.cinematic=await music();
  c('cinematic starts without fetching the original orchestra',heard && initial.soundtrack==='cinematic' && !initial.kit && !initial.fallback,JSON.stringify(initial.recorded));
  await selectScore('original');
  c('music engine runs (stage silent under automation)', await page.waitFor('!!globalThis.b5Music?.()?.engine', 20000), JSON.stringify(await music()));
  const t0 = Date.now();
  const ready = await page.waitFor('globalThis.b5Music?.()?.kit?.ready === true', 90000);
  const m1 = await music();
  evidence.kit = {...m1?.kit, secondsToReady: (Date.now() - t0) / 1000};
  c('recorded kit loads in the game', ready && m1.kit.instruments.length >= 10 && m1.kit.failed === 0, JSON.stringify(evidence.kit));
  c('automation stays silent', m1.silent === false && (await page.js('globalThis.b5WeaponFeel?.()?.audio?.silent')) === true, 'music.silent is false only because of ?music=1; stage silent: ' + (await page.js('globalThis.b5WeaponFeel?.()?.audio?.silent')));
  c('hostile engages', (await staging.command('engage')).outcome.ok);
  await sleep(6000);
  const m2 = await music();
  evidence.transport = m2.engine;
  evidence.history = m2.history;
  evidence.inFlight = {cue: m2.cue, intensity: m2.intensity, scheduled: m2.engine?.scheduled, sampled: m2.engine?.sampled, late: m2.engine?.late, voices: m2.engine?.voices};
  c('sampled notes play in flight', m2.engine?.sampled > 0 && m2.engine.late === 0, JSON.stringify(evidence.inFlight));
  const errors = (page.errors ?? []).filter((e) => /music|kit|decode/i.test(e));
  c('no music or kit errors on the page', errors.length === 0, errors.slice(0, 3).join(' | '));

  // Settings: the Music slider apart from the effects groups.
  await page.js(`document.getElementById('controls')?.click()`); await sleep(600);
  const open = await page.js(`document.getElementById('settings')?.open === true`);
  if (!open) await page.js(`document.getElementById('settings')?.showModal?.()`);
  await page.js(`document.getElementById('volumeSettings')?.scrollIntoView({block:'center'})`); await sleep(300);
  const sliders = JSON.parse(await page.js(`JSON.stringify([...document.querySelectorAll('#volumeSettings input[type=range]')].map(s=>[s.getAttribute('aria-label'),Number(s.value)]))`));
  evidence.sliders = sliders;
  c('Settings shows the default Music slider apart from the effects groups', sliders.some(([l, v]) => l === 'Music volume' && v === 33) && sliders.length >= 7, JSON.stringify(sliders));
  await page.shot('01-settings-music-slider');
  const before = await buses();
  const setSlider = (label, value) => page.js(`(()=>{const s=document.querySelector('#volumeSettings input[aria-label="${label} volume"]');s.value=${value};s.dispatchEvent(new Event('input',{bubbles:true}));return s.value;})()`);
  await setSlider('Music', 30); await sleep(500);
  const after = await buses();
  evidence.buses = {before, afterMusic30: after};
  const others = Object.keys(before).filter((k) => k !== 'music');
  c('Music slider scales only the music bus, live', Math.abs(after.music - .09) < .005 && Math.abs(before.music - .33**2) < .005 && others.every((k) => after[k] === before[k]), 'music ' + before.music + ' -> ' + after.music + '; weapons ' + before.weaponHeavy + ' -> ' + after.weaponHeavy);
  await page.shot('02-music-slider-30');
  await setSlider('Weapons', 0); await sleep(500);
  const afterWeapons = await buses();
  evidence.buses.afterWeapons0 = afterWeapons;
  c('Silencing an effects group leaves the music bus alone', afterWeapons.weaponHeavy === 0 && afterWeapons.music === after.music, JSON.stringify({weaponHeavy: afterWeapons.weaponHeavy, music: afterWeapons.music}));
  const stored = JSON.parse(await page.js(`localStorage.getItem('epsilon.volumes')`) ?? 'null');
  c('Music volume persists with the other sliders', stored?.music === 30 && stored?.weapons === 0, JSON.stringify(stored));
  c('original selection persisted',await page.js("localStorage.getItem('epsilon.soundtrack')==='original'"));
  await selectScore('cinematic');
  const resumed=await playing(),live=evidence.switchedBack=await music();
  c('cinematic resumes the active state on the same bus',resumed&&live.soundtrack==='cinematic'&&!live.kit&&!live.fallback&&(await buses()).music===after.music,JSON.stringify(live.recorded));
  await setSlider('Weapons', 100); await setSlider('Music', 33);
} catch (error) {
  c('music settings run', false, String(error?.stack ?? error));
} finally {
  writeFileSync(join(outDir, 'evidence.json'), JSON.stringify(evidence, null, 1));
  try { staging?.stop?.(); } catch {}
  await checks.finish(page, join(outDir, 'checks.json'));
}
