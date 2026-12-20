// Headless Edge check of the own-jump-point and planet-strike effects (chapter 4-5 engine items 3-5).
// Usage: node tools/validation/fx-edge.mjs <basePort> [outDir]    (uses basePort..basePort+2; builds the client into outDir/client)
// Frames at 1280x720: vortex arrival, jumpOut, and the shatter sequence (a contact sheet of it). Writes PNGs, sheet and results.json.
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a base port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/fx-check');
const secrets = [], checks = createChecks(secrets), c = checks.check;
const root = await buildClient(join(outDir, 'client'));
const shots = {};
async function session(name, port, scenario, run) {
  let page, staging;
  try {
    staging = await startStagingHost({script: 'tools/validation/fx-staging-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control-' + name)});
    page = await launchEdge({name, outDir, width: 1280, height: 720});
    secrets.push(...staging.secrets);
    c(name + ': joined', await joinAsPilot(page, staging.url, 'Fx check', {focus: false}));
    const r = await staging.command('stage', {scenario});
    c(name + ': staged', r.outcome.ok, JSON.stringify(r.outcome));
    await run(page, staging);
    c(name + ': no page errors', page.errors.length === 0, page.errors.slice(0, 2).join(' | '));
  } catch (error) { c(name + ' script', false, String(error?.stack ?? error)); }
  finally { try { await page?.close(); } finally { staging?.stop(); } }
}
const waitFor = async (staging, test, ms = 30000) => { for (let t = Date.now(); Date.now() - t < ms; await sleep(250)) { const r = await staging.command('report'); if (test(r.state)) return r.state; } return null; };
// Take frames as fast as they come while the sim reports `test` true (or until ms elapse); returns [{name, state}].
async function burst(page, staging, tag, count, gapMs) {
  const out = [];
  for (let i = 0; i < count; i++) { const name = `${tag}-${String(i).padStart(2, '0')}`; await page.shot(name); out.push({name, t: Date.now()}); if (gapMs) await sleep(gapMs); }
  return out;
}

await session('vortex', base, 'vortex', async (page, staging) => {
  await sleep(5200);
  shots.vortex = await burst(page, staging, 'vortex', 14, 0);
  const s = (await staging.command('report')).state;
  c('vortex: the scene ran (ships present)', s.node === 'show' && s.ships.length === 2, JSON.stringify(s));
  const later = await waitFor(staging, (st) => st.ships.every((x) => !x.vortex), 15000);
  c('vortex: jump point collapsed, ships free', !!later, JSON.stringify(later));
});
await session('jumpout', base + 1, 'jumpout', async (page, staging) => {
  const s = await waitFor(staging, (st) => st.ships.some((x) => x.vortex === 'depart'), 90000);
  c('jumpout: ship opened its own jump point at the end of its route', !!s, JSON.stringify(s));
  shots.jumpout = await burst(page, staging, 'jumpout', 10, 0);
  const gone = await waitFor(staging, (st) => st.ships.every((x) => x.gone && x.departed), 15000);
  c('jumpout: ship left and is marked departed', !!gone, JSON.stringify(gone));
});
await session('shatter', base + 2, 'shatter', async (page, staging) => {
  const s = await waitFor(staging, (st) => st.strikes === 1, 25000);
  c('shatter: strike started and flag set', !!s && s.flag === true, JSON.stringify(s));
  shots.shatter = await burst(page, staging, 'shatter', 16, 1100);
  await sleep(3000); await page.shot('shatter-final');
  const dom = await page.js(`JSON.stringify({canvas:!!document.querySelector('canvas')})`);
  c('shatter: canvas alive', /true/.test(dom), dom);
});
writeFileSync(join(outDir, 'frames.json'), JSON.stringify(shots, null, 1));
const frames = shots.shatter.map((f) => f.name).filter((_, i) => i % 1 === 0).slice(0, 16);
const cells = frames.map((f) => `<figure><img src="${pathToFileURL(join(outDir, f + '.png')).href}"><figcaption>${f}</figcaption></figure>`).join('');
writeFileSync(join(outDir, 'sheet.html'), `<style>body{margin:0;background:#111;color:#ccc;font:12px sans-serif;display:grid;grid-template-columns:repeat(4,320px);grid-auto-rows:180px}figure{margin:0;position:relative}img{width:320px;height:180px;display:block}figcaption{position:absolute;left:4px;top:2px}</style>${cells}`);
const sheet = await launchEdge({name: 'sheet', outDir, width: 1280, height: 720});
await sheet.goto(pathToFileURL(join(outDir, 'sheet.html')).href); await sleep(1500); await sheet.shot('contact-sheet-shatter');
await checks.finish(sheet, 'results.json');
