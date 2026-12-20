// Headless Edge flythrough of the hunting customs cutter on the real ch1-chrysalis 'home' node.
// Usage: node tools/validation/cutter-flythrough-edge.mjs <port> [outDir]    (ports port..port+1; builds the client into outDir/client)
// Session a: a server-side pilot flies the lane toward Babylon 5 straight through the cutter's ring (frames: arrival, the cutter turns, closing, scanned).
// Session b: the pilot swings 3 km wide at speed (frames: the cutter turns, chases, the pilot gets away). Contact sheet + results.json.
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/cutter-flythrough');
const secrets = [], checks = createChecks(secrets), c = checks.check, log = [];
const root = await buildClient(join(outDir, 'client'));
const report = async (staging) => (await staging.command('report')).state;
async function session(name, port, offset, steps) {
  const page = await launchEdge({name, outDir, width: 1920, height: 1080}), staging = await startStagingHost({script: 'tools/validation/cutter-flythrough-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control-' + name)});
  secrets.push(...staging.secrets);
  try {
    c(name + ': joined', await joinAsPilot(page, staging.url, 'Cutter check', {focus: false}));
    const r = await staging.command('stage');
    c(name + ': staged at home', r.outcome.ok && r.outcome.result === 'home', JSON.stringify(r.outcome));
    await sleep(1500); await page.shot(name + '1-arrival');
    await staging.command('fly', {offset});
    await steps(page, staging);
    c(name + ': no page errors', page.errors.length === 0, page.errors[0]);
  } catch (error) { c(name + ' script', false, String(error?.stack ?? error)); }
  await staging.command('stop').catch(() => {}); staging.stop(); await page.close?.();
}
await session('a', base, 0, async (page, staging) => {
  await sleep(3500); const s1 = await report(staging); await page.shot('a2-turning'); log.push({a2: s1});
  c('a: the cutter turned to hunt and moved', s1.cutter.pursuing, JSON.stringify(s1));
  await sleep(2500); await page.shot('a3-closing'); log.push({a3: await report(staging)});
  let s = null; for (let i = 0; i < 40; i++) { s = await report(staging); if (s.stage !== 'active' || s.node !== 'home') break; await sleep(500); }
  await page.shot('a4-scanned'); log.push({a4: s});
  c('a: the pass through the ring was scanned and the record seized', s.node === 'seized' || s.stage === 'failure' || s.detected, JSON.stringify(s));
});
await session('b', base + 1, 3200, async (page, staging) => {
  await sleep(3500); const s1 = await report(staging); await page.shot('b2-turning'); log.push({b2: s1});
  c('b: the cutter hunts the wide route too', s1.cutter.pursuing, JSON.stringify(s1));
  await sleep(6000); await page.shot('b3-running'); const s2 = await report(staging); log.push({b3: s2});
  c('b: not scanned while running wide', !s2.detected && s2.node === 'home', JSON.stringify(s2));
});
const frames = ['a1-arrival', 'a2-turning', 'a3-closing', 'a4-scanned', 'b2-turning', 'b3-running'];
const cells = frames.map((f) => `<figure><img src="${pathToFileURL(join(outDir, f + '.png')).href}"><figcaption>${f}</figcaption></figure>`).join('');
writeFileSync(join(outDir, 'sheet.html'), `<style>body{margin:0;background:#111;color:#ccc;font:14px sans-serif;display:grid;grid-template-columns:repeat(3,640px);grid-auto-rows:360px}figure{margin:0;position:relative}img{width:640px;height:360px;display:block}figcaption{position:absolute;left:4px;top:2px;background:#000a;padding:1px 5px}</style>${cells}`);
const sheet = await launchEdge({name: 'sheet', outDir, width: 1920, height: 720});
await sheet.goto(pathToFileURL(join(outDir, 'sheet.html')).href); await sleep(1500); await sheet.shot('contact-sheet');
writeFileSync(join(outDir, 'notes.json'), JSON.stringify(log, null, 1));
await checks.finish(sheet, 'results.json');
