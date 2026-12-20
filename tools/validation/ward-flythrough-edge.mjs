// Headless Edge flythrough of the escort ward rule on the real ch1-mind-war 'depart' node (ferry Quiet Ash).
// Usage: node tools/validation/ward-flythrough-edge.mjs <basePort> [outDir]    (ports basePort..basePort+2; builds the client into outDir/client)
// Session A (1920x1080): docked at the berth, undock, the ward joins at once and flies. Session B (1920x1080): the pilot starts 4 km out, so the
// ward waits ("waiting for you" + hail), then the server-side pilot closes in and the ward is underway. Session C (1440x900): the same as B, one frame.
// Writes numbered PNGs, a contact sheet of session A and B frames, and results.json (invites redacted).
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a base port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/ward-flythrough');
const secrets = [], checks = createChecks(secrets), c = checks.check;
const log = [];
const root = await buildClient(join(outDir, 'client'));
const texts = (page) => page.js(`JSON.stringify({hail:(()=>{const e=document.querySelector('#flightRadio:not([data-source=beat])');return e&&!e.hidden?e.innerText.replace(/\\s+/g,' '):null;})(),
  progress:[...document.querySelectorAll('*')].filter(e=>e.children.length===0&&/waiting for you|underway|holding at the gate|has arrived/.test(e.textContent)).map(e=>e.textContent.trim()).slice(0,3)})`).then((v) => JSON.parse(v));

// The objective's progress line lives in the Journal (the HUD card shows the title and the navigation readout); open it, photograph it, close it.
async function journal(page, name) {
  await page.clickText('Journal'); await sleep(1200); await page.shot(name);
  const limit = (promise) => Promise.race([promise, sleep(8000).then(() => 'TIMEOUT')]);
  const text = await limit(page.js(`[...document.querySelectorAll('li,p,div')].filter(e=>e.children.length===0&&/waiting for you|underway|holding at the gate|has arrived/.test(e.textContent)).map(e=>e.textContent.trim()).join(' || ')`));
  await limit(page.clickText('Close')); await sleep(500);
  return text;
}
async function session(name, port, width, height, far, steps) {
  let page, staging;
  try {
    staging = await startStagingHost({script: 'tools/validation/ward-flythrough-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control-' + name)});
    page = await launchEdge({name, outDir, width, height});
    secrets.push(...staging.secrets);
    c(name + ': joined', await joinAsPilot(page, staging.url, 'Ward check', {focus: false}));
    let r = await staging.command('stage', {far});
    c(name + ': staged at depart', r.outcome.ok && r.outcome.result === 'depart', JSON.stringify(r.outcome));
    await steps(page, staging);
    c(name + ': no page errors', page.errors.length === 0, page.errors[0]);
  } catch (error) {
    c(name + ' script', false, String(error?.stack ?? error));
  } finally {
    try { await page?.close(); }
    finally { staging?.stop(); }
  }
}
const waitState = async (staging, test, ms = 90000) => { for (let t = Date.now(); Date.now() - t < ms; await sleep(500)) { const r = await staging.command('report'); if (test(r.state)) return r.state; } return null; };

await session('a', base, 1920, 1080, false, async (page, staging) => {
  await sleep(1500); await page.shot('a1-docked');
  await page.click('#undock'); await sleep(1500); await page.shot('a2-undocked');
  await staging.command('fly');
  const s0 = await waitState(staging, (s) => s.ward?.joined && s.ward.speed > 0);
  c('a: ward joined and moving after undock', !!s0, JSON.stringify(s0)); log.push({a0: s0});
  await sleep(2500); await page.shot('a3-underway'); const t3 = await texts(page);
  await sleep(10000); await page.shot('a4-underway-later'); const s4 = (await staging.command('report')).state; log.push({a3: t3, a4: s4});
  c('a: ward moved between frames', s0 && s4 && Math.hypot(s4.ward.x - s0.ward.x, s4.ward.z - s0.ward.z) > 200, JSON.stringify([s0?.ward, s4?.ward]));
});
await session('b', base + 1, 1920, 1080, true, async (page, staging) => {
  await sleep(3000); await page.mouseClick(960, 700); await page.shot('b1-waiting'); const t1 = await texts(page);
  const s1 = (await staging.command('report')).state;
  c('b: ward waits (not joined, not moving) with the pilot 4 km out', s1.ward && !s1.ward.joined && s1.ward.speed === 0, JSON.stringify(s1.ward));
  const j1 = await journal(page, 'b1j-waiting-journal'); log.push({b1: t1, s1, j1});
  c('b: the journal progress line says waiting for you', /waiting for you/.test(j1), j1);
  await staging.command('fly');
  const s2 = await waitState(staging, (s) => s.ward?.joined && s.ward.speed > 0);
  c('b: ward joins when the pilot closes in', !!s2, JSON.stringify(s2));
  await sleep(1500); await page.shot('b2-joined'); const t2 = await texts(page);
  await sleep(9000); await page.shot('b3-underway'); const t3 = await texts(page); const s3 = (await staging.command('report')).state;
  const j3 = await journal(page, 'b3j-underway-journal'); log.push({b2: t2, b3: t3, s3, j3});
  c('b: the journal progress line says underway with a distance', /underway · [\d.]+ km to go/.test(j3), j3);
  c('b: ward moved after joining', s2 && s3 && Math.hypot(s3.ward.x - s2.ward.x, s3.ward.z - s2.ward.z) > 150, JSON.stringify([s2?.ward, s3?.ward]));
});
await session('c', base + 2, 1440, 900, true, async (page, staging) => {
  await sleep(3000); await page.mouseClick(720, 600); await journal(page, 'c1-waiting-journal-1440');
  await staging.command('fly'); await waitState(staging, (s) => s.ward?.joined && s.ward.speed > 0); await sleep(1500); await page.shot('c2-underway-1440');
});

// Contact sheet of the 1920x1080 frames (an HTML page of the PNGs, photographed at 1920x1080).
const frames = ['a1-docked', 'a2-undocked', 'b1-waiting', 'b1j-waiting-journal', 'b3-underway', 'b3j-underway-journal'];
const cells = frames.map((f) => `<figure><img src="${pathToFileURL(join(outDir, f + '.png')).href}"><figcaption>${f}</figcaption></figure>`).join('');
writeFileSync(join(outDir, 'sheet.html'), `<style>body{margin:0;background:#111;color:#ccc;font:14px sans-serif;display:grid;grid-template-columns:repeat(3,640px);grid-auto-rows:360px}figure{margin:0;position:relative}img{width:640px;height:360px;display:block}figcaption{position:absolute;left:4px;top:2px;background:#000a;padding:1px 5px}</style>${cells}`);
const sheet = await launchEdge({name: 'sheet', outDir, width: 1920, height: 720});
await sheet.goto(pathToFileURL(join(outDir, 'sheet.html')).href); await sleep(1500); await sheet.shot('contact-sheet');
writeFileSync(join(outDir, 'notes.json'), JSON.stringify(log, null, 1));
await checks.finish(sheet, 'results.json');
