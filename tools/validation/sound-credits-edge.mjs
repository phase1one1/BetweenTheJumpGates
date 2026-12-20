// Headless Edge check: Settings shows the Sound credits list (3 CC-BY sounds), the recorded clips are fetched, and the
// Sound test panel lists the recorded clips section.
// Usage: node tools/validation/sound-credits-edge.mjs <host-url> [outDir]
// Pass the "Private host controls" URL (it carries the host key, needed for Test mode). Host: node scripts/play.mjs --lan --port <port> --temporary --build
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {joinAsPilot, setTestMode} from './lib/host.mjs';
const [url, outDir = '.tmp/sound-credits'] = process.argv.slice(2);
if (!url) throw new Error('Pass the host URL.');
const page = await launchEdge({name: 'sound-credits', outDir, height: 1000});
const checks = createChecks();
const c = checks.check;
try {
  c('launched', await joinAsPilot(page, url, 'Sound credits', {settleMs: 2500, focus: false}));
  const info = await page.js(`(()=>{const box=document.getElementById('soundCredits');return box?{items:box.querySelectorAll('li').length,
    links:[...box.querySelectorAll('a')].map(a=>a.href),text:box.innerText.slice(0,600)}:null;})()`);
  console.log(JSON.stringify(info));
  c('credits section mounted', !!info);
  c('three CC-BY entries', info?.items === 3);
  c('credits link to freesound and creativecommons', !!info && info.links.filter(l => l.includes('freesound.org')).length === 3 && info.links.filter(l => l.includes('creativecommons.org')).length === 3);
  c('credits name the authors', /GrimmReaperSounds/.test(info?.text) && /lewis100011/.test(info?.text) && /smcameron/.test(info?.text));
  const fetched = await page.js(`performance.getEntriesByType('resource').map(r=>r.name).filter(n=>/\\.(ogg|m4a)(\\?|$)/.test(n)).length`);
  console.log('audio files fetched', fetched);
  c('recorded clips were fetched (OGG)', fetched >= 33);
  // Ctrl+Alt+S needs Test mode (setting #soundtest in the address reloads the app), so use the host-controls URL.
  c('test mode on', await setTestMode(page, true) === 'ok'); await sleep(1500);
  await page.js(`window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyS',ctrlKey:true,altKey:true,bubbles:true}))`);
  await page.waitForSelector('#soundTestPanel', 8000);
  const panel = await page.js(`(()=>{const d=[...document.querySelectorAll('#soundTestPanel details')].find(x=>/Recorded clips/.test(x.querySelector('summary')?.textContent));return d?d.querySelector('summary').textContent+' | '+d.textContent.slice(0,400):null;})()`);
  console.log(panel);
  c('Sound test lists recorded clips', !!panel && /fire\.pulse|missile\.detonation/.test(panel));
  await page.js(`document.getElementById('soundTestPanel')?.remove()`);
  await page.js(`document.getElementById('controls')?.click()`); await sleep(500);
  await page.js(`document.getElementById('soundCredits')?.setAttribute('open','')`);
  await page.js(`document.getElementById('soundCredits')?.scrollIntoView({block:'center'})`); await sleep(400);
  await page.shot('01-sound-credits');
} catch (e) { c('script', false, e.message); }
await checks.finish(page, 'results.json');
