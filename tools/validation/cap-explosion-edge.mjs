// Headless Edge: a capital ship destroyed through the real destroyShip path; frame sequence + contact sheet (owner 2026-12-03).
// Usage: node tools/validation/cap-explosion-edge.mjs <port> <label> [outDir] [hull] [--client dir] [--second hull] [--dist m] [--yaw rad]
//        [--ages 20,60] [--gpu] [--quality low|medium|high] [--fly m,m] [--up m]
// Frames: 40% hull, 15% hull, then the reactor warning and the given seconds after detonation, timed on the published event clock.
// --client reuses a finished client build, so two builds can be compared with the same poses, seeds and moments.
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const words = [], options = {};
for (let i = 2; i < process.argv.length; i++) {
  const word = process.argv[i], next = process.argv[i + 1];
  if (!word.startsWith('--')) words.push(word);
  else options[word.slice(2)] = next && !next.startsWith('--') ? process.argv[++i] : true;
}
const base = Number(words[0]), label = words[1] ?? 'run';
if (!base) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(words[2] ?? '.tmp/cap-explosion'), hull = words[3] ?? 'octurion';
const secrets = [], checks = createChecks(secrets), c = checks.check;
const ages = String(options.ages ?? '-1.2,0.3,1.2,2.5,5,8').split(',').map(Number);
const gpu = options.gpu ? ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--force_high_performance_gpu'] : [];
const quality = options.quality;
let page, staging, sheet;
try {
  const root = options.client ? resolve(options.client) : await buildClient(join(outDir, 'client-' + label));
  staging = await startStagingHost({script: 'tools/validation/cap-explosion-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control-' + label)});
  secrets.push(...staging.secrets);
  page = await launchEdge({name: 'cap-' + label, outDir, width: 1280, height: 720, ...(gpu.length && {extraArgs: gpu})});
  c('joined', await joinAsPilot(page, staging.url, 'Cap check', {focus: true}));
  if (quality) c('quality ' + quality, await page.js(`(()=>{const s=[...document.querySelectorAll('select')].find(s=>[...s.options].some(o=>o.value==='${quality}')&&[...s.options].some(o=>o.value==='low'));if(!s)return false;s.value='${quality}';s.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`));
  c('staged', (await staging.command('stage', {hull, second: options.second, look: Number(options.look ?? NaN)})).outcome.ok);
  for (let i = 0; i < 40; i++) { await sleep(500); const s = (await staging.command('report')).state; if (s?.hull) break; }
  await staging.command('range', {dist: Number(options.dist ?? 800), yaw: Number(options.yaw ?? .35)});
  await sleep(2500);
  const names = [], real = [];
  const snap = async (name, caption) => { await page.shot(`${label}-${name}`); names.push(`${label}-${name}`); real.push(caption); };
  for (const percent of [40, 15]) { await staging.command('hurt', {fraction: percent / 100}); await sleep(4000); await snap(`hull${percent}`, `${percent}% hull`); }
  // The event clock: seconds since the first detonation, kept running after the event has left the snapshot.
  await page.js(`globalThis.capAge=()=>{const s=globalThis.b5LastState,hit=s?.impacts?.find(h=>Number.isFinite(h.detonateTick));
    if(hit&&!globalThis.capZero)globalThis.capZero=performance.now()+(hit.detonateTick-s.tick)/30*1000;return globalThis.capZero?(performance.now()-capZero)/1000:-9;};setInterval(capAge,20);true`);
  await staging.command('kill', {gap: Number(options.gap ?? 0)});
  const flights = String(options.fly ?? '').split(',').filter(Boolean).map(Number); // one position per frame later than 15 s
  const deadline = Date.now() + (Math.max(...ages) + 20) * 1000;
  for (const age of ages) {
    if (flights.length && age > 15) await staging.command('move', {ahead: flights.shift(), up: Number(options.up ?? 0)});
    while (await page.js('capAge()') < age) if (Date.now() > deadline) throw new Error('No detonation reached the client: ' + page.errors.slice(0, 3).join(' | ')); else await sleep(Math.max(10, Math.min(500, (age - await page.js('capAge()')) * 700)));
    await snap(('t' + age).replace('-', 'm').replace('.', '_'), '');
    real[real.length - 1] = `${age}s after detonation`;
  }
  writeFileSync(join(outDir, label + '-frames.json'), JSON.stringify({names, real, stats: await page.js('({soak:globalThis.b5SoakStats?.(),feel:globalThis.b5WeaponFeel?.().scene})')}));
  c('no page errors', page.errors.length === 0, page.errors.slice(0, 2).join(' | '));
  const cells = names.map((f, i) => `<figure><img src="${pathToFileURL(join(outDir, f + '.png')).href}"><figcaption>${label} ${real[i]}</figcaption></figure>`).join('');
  writeFileSync(join(outDir, label + '-sheet.html'), `<style>body{margin:0;background:#111;color:#ff0;font:14px sans-serif;display:grid;grid-template-columns:repeat(3,426px);grid-auto-rows:240px}figure{margin:0;position:relative}img{width:426px;height:240px;display:block}figcaption{position:absolute;left:4px;top:2px}</style>${cells}`);
  sheet = await launchEdge({name: 'sheet-' + label, outDir, width: 1280, height: 720});
  await sheet.goto(pathToFileURL(join(outDir, label + '-sheet.html')).href); await sleep(1500); await sheet.shot('contact-sheet-' + label);
} catch (error) { c('script completed', false, String(error?.stack ?? error)); }
finally { try { await sheet?.close(); await page?.close(); } finally { staging?.stop(); } }
await checks.finish(page ?? sheet, label + '-results.json');
