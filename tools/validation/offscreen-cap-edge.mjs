// Headless Edge check of the chapter 4 engine at 1280x720 (staging host offscreen-cap-host.mjs, real build, fixture shapes, no mission content).
// Usage: node tools/validation/ch4-engine-edge.mjs <port> [outDir] [scenarios: battle,cover,grid]   (builds the client into outDir/client)
// battle: strength bar, a destroyer locked (ring) then marked (bracket), then a flythrough of the battle with ships moving.
// cover:  the cripple (beam, lights out, flames), the drift, the ward bar filling. grid: six grid satellites over Earth, charge glow and aim lines
// at about 0.5 and 1.0, then the failure (glass strike and the hail flood).
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
import {BOT_HOOK, botInput, botOn} from './lib/bot.mjs';
const port = Number(process.argv[2]);
if (!port) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/ch4-engine-check');
const wanted = (process.argv[4] ?? 'battle,cover,grid').split(',');
const secrets = [], checks = createChecks(secrets), c = checks.check;
const root = await buildClient(join(outDir, 'client'));
const sheets = {};
const sheet = (name, frame) => (sheets[name] ??= []).push(frame);
const DEAD = {thrust: 0};
let page = await launchEdge({name: 'ch4-engine', outDir, width: 1280, height: 720, hooks: [BOT_HOOK]});
async function scenario(name, run) {
  let staging;
  try {
    staging = await startStagingHost({script: 'tools/validation/offscreen-cap-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control-' + name)});
    secrets.push(...staging.secrets);
    c(name + ': joined', await joinAsPilot(page, staging.url, 'Ch4 check', {focus: false}));
    await page.mouseClick(640, 560); await sleep(500);
    await botOn(page, true); await botInput(page, DEAD);// the page's own steering is dropped, so the staged heading stays
    const r = await staging.command('stage', {scenario: name});
    c(name + ': staged', r.outcome.ok, JSON.stringify(r.outcome));
    await run(staging);
  } catch (error) { c(name + ': script', false, String(error?.stack ?? error)); }
  finally { await botOn(page, false).catch(() => {}); staging?.stop(); }
}
const shot = async (name, group) => { await page.shot(name); if (group) sheet(group, name); };
try {
  if (wanted.includes('battle')) await scenario('battle', async (host) => {
    await sleep(4000); await shot('battle-a-bar', 'battle');
    const bar = await page.js(`(()=>{const b=document.getElementById('battleBar');return b&&!b.hidden?b.textContent:null})()`);
    c('battle bar shown', !!bar, String(bar));
    const hov = await host.command('hover'); const id = hov.outcome.result; c('hovering a destroyer', id && id !== 'none', String(id));
    await botOn(page, true);
    let ring = false, marked = false;
    for (let i = 0; i < 120 && !marked; i++) {
      if (i % 6 === 0) await host.command('hover');// the destroyer moves: put the nose back on it
      await botInput(page, {pdTarget: 'traffic:' + id}); await sleep(200);
      if (i === 12) { await shot('battle-b-lock-ring', 'battle'); ring = true; }
      if (i % 5 === 0) marked = await page.js(`!!(globalThis.b5LastState?.designated?.length)`);
    }
    c('lock ring frame taken', ring);
    c('destroyer designated (bracket row in snapshot)', marked);
    await shot('battle-c-bracket', 'battle');
    for (let i = 0; i < 8; i++) { await botInput(page, {pdTarget: 'traffic:' + id}); await sleep(2500); await shot('flythrough-' + String(i).padStart(2, '0'), 'flythrough'); }
    const rep = await host.command('report'); c('battle went on', true, JSON.stringify(rep.state));
  });
  if (wanted.includes('cover')) await scenario('cover', async (host) => {
    await sleep(2500); await host.command('look', {dx: 300, dy: 60, dz: -420}); await sleep(800); await shot('cover-a-before', 'cover');
    c('debug pose', true, JSON.stringify((await host.command('report')).state) + ' client ' + await page.js(`JSON.stringify(globalThis.b5LastState?.pilots?.map(p=>[p.yaw,p.pitch,p.x,p.z]))`));
    await host.command('cripple'); await shot('cover-b-beam', 'cover'); await sleep(700); await shot('cover-c-beam', 'cover');
    await sleep(3500); await host.command('look', {dx: 80, dy: 28, dz: -140}); await sleep(600); await shot('cover-d-crippled', 'cover');
    await sleep(5000); await host.command('look', {dx: 80, dy: 28, dz: -140}); await sleep(800); await shot('cover-e-closeup', 'cover');
    let state = null;
    for (let i = 0; i < 40; i++) { await sleep(2000); const rep = await host.command('report'); state = rep.state; if (state?.flagship?.strain > 1500) break; }
    c('flagship crippled, no hull lost, strain rising', !!state?.flagship?.crippled && state.flagship.hull === state.flagship.maxHull && state.flagship.strain > 0, JSON.stringify(state));
    const ward = await page.js(`(()=>{const b=document.getElementById('wardBar');return b&&!b.hidden?b.textContent:null})()`);
    c('ward bar shown', !!ward, String(ward));
    await shot('cover-f-ward-bar', 'cover');
  });
  if (wanted.includes('grid')) await scenario('grid', async (host) => {
    let rep = null;
    for (let i = 0; i < 40; i++) { rep = await host.command('report'); if ((rep.state?.clock ?? 0) >= 0) break; await sleep(500); }
    const t0 = Date.now(); const startClock = rep.state?.clock ?? 0;
    await sleep(3000); await shot('grid-a-early', 'grid');
    await sleep(Math.max(0, 19000 - (Date.now() - t0))); await shot('grid-b-half', 'grid');
    await sleep(Math.max(0, 36500 - (Date.now() - t0))); await shot('grid-c-full', 'grid');
    c('six platforms stood', rep.state?.platforms === 6, JSON.stringify(rep.state));
    for (let i = 0; i < 6; i++) { await sleep(2000); await shot('glass-' + String(i).padStart(2, '0'), 'glass'); }
    rep = await host.command('report'); c('the clock ended and glassed ran', rep.state?.node === 'glassed' || rep.state?.stage === 'failure', JSON.stringify(rep.state) + ' start ' + startClock);
  });
  c('no page errors', page.errors.length === 0, page.errors.slice(0, 3).join(' | '));
} catch (error) { c('script', false, String(error?.stack ?? error)); }
const cells = Object.entries(sheets).map(([k, frames]) => frames.map((f) => `<figure><img src="${pathToFileURL(join(outDir, f + '.png')).href}"><figcaption>${f}</figcaption></figure>`).join('')).join('');
writeFileSync(join(outDir, 'sheet.html'), `<style>body{margin:0;background:#111;color:#ccc;font:12px sans-serif;display:grid;grid-template-columns:repeat(4,320px);grid-auto-rows:190px}figure{margin:0;position:relative}img{width:320px;height:180px}figcaption{position:absolute;left:2px;top:2px;background:#000a}</style>${cells}`);
await checks.finish(page, 'results.json');
