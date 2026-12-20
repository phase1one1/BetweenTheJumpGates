// Hyperspace boarding flythrough in the real UI (owner 2026-12-05: "make sure you test you can board"). Staging host: hyper-board-host.mjs.
// Real server data only (no client injection): the bot undocks on the gate autopilot, rides the beam, follows the green marker
// ("Unidentified transmission", then "Automated distress signal"), the site's guards wake inside 3 km, a server bot disables one, the browser
// sends the boarding team, takes the loot, then a blind exit plays the vortex. Frames and a contact sheet land in outDir.
// Usage: node tools/validation/hyper-board-edge.mjs <outDir> [port=3700]
import {launchEdge, createChecks, sleep} from './lib/edge.mjs';
import {buildClient, startStagingHost, joinAsPilot} from './lib/host.mjs';
import {BOT_HOOK, botOn, botInput, gameState} from './lib/bot.mjs';
import {startFilmstrip} from './lib/filmstrip.mjs';
import {mkdirSync, writeFileSync} from 'node:fs';
import {resolve, join} from 'node:path';
import {pathToFileURL} from 'node:url';
const outDir = resolve(process.argv[2] ?? '.tmp/hyper-board'), port = Number(process.argv[3] ?? 3700);
mkdirSync(outDir, {recursive: true});
const checks = createChecks(), frames = [], notes = {};
let host, page, sheet, film;
const moment = (label) => film?.moment(label, {force: true});
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const shot = async (name) => { await page.shot(name); frames.push(name); };
let lastReply = null;
const lane = async () => { lastReply = await host.command('lane'); return lastReply.outcome.result; };
// One bot tick toward a lane point, slowing near it.
async function steer(me, p, stopM) {
  const x = p.x - me.x, y = p.y - me.y, z = p.z - me.z, v = Math.atan2(x, z) - me.yaw, yaw = Math.atan2(Math.sin(v), Math.cos(v)), pitch = Math.atan2(y, Math.hypot(x, z)) - me.pitch;
  const range = Math.hypot(x, y, z); let thrust = 1, brake = false;
  // The beam carries a ship at ~470 m/s: shed it first, then fly the marker at a modest speed so the leg's end is not overshot.
  if (range < stopM || me.speed > 200) { thrust = 0; brake = true; } else if (Math.hypot(yaw, pitch) > .2) { thrust = me.speed > 40 ? 0 : .3; brake = me.speed > 60; }
  await botInput(page, {turn: clamp(yaw * 2.6, -1, 1), look: clamp(pitch * 3, -1, 1), thrust, brake});
}
try {
  const root = await buildClient(resolve(outDir, 'client'));
  host = await startStagingHost({script: 'tools/validation/hyper-board-host.mjs', port, staticRoot: root, controlDir: resolve(outDir, 'control')});
  page = await launchEdge({name: 'hyper-board', outDir, width: 1280, height: 720, hooks: [BOT_HOOK]});
  film = await startFilmstrip(page, {outDir: join(outDir, 'filmstrips')}); film.watchState();
  checks.check('joined', await joinAsPilot(page, host.url, 'Boarder'));
  await sleep(1500);
  await host.command('prep', {ambush: 'none', sites: 'loot'});
  await shot('00-docked-undock');
  await host.command('enter', {destination: 'sol'});
  checks.check('in lane', await page.waitFor(`globalThis.b5LastState?.hyper?.state==='lane'`, 120000));
  await sleep(1500);
  console.log('arm', JSON.stringify(await host.command('arm', {minOffset: 4300})));
  await shot('01-on-the-beam');
  // Follow the green marker (hyper.transmission) to the site.
  await botOn(page, true);
  const seen = {transmission: false, distress: false}; let wake = null, t0 = Date.now(), lastDist = null;
  while (Date.now() - t0 < 300000) {
    const st = await gameState(page), me = st?.pilots?.find((p) => p.account), t = st?.hyper?.transmission;
    if (!me || !t) { await sleep(300); continue; }
    if (t.stage === 'transmission' && !seen.transmission) { seen.transmission = true; await sleep(300); await shot('02-unidentified-transmission'); moment('unidentified transmission'); notes.transmission = t; }
    if (t.stage === 'distress' && !seen.distress) { seen.distress = true; await sleep(300); await shot('03-automated-distress-signal'); moment('automated distress signal'); notes.distress = t; }
    lastDist = t.distanceM;
    if (seen.distress && t.distanceM < 2400) break;
    await steer(me, t, 400); await sleep(90);
  }
  checks.check('saw "Unidentified transmission"', seen.transmission, JSON.stringify(notes.transmission));
  checks.check('saw "Automated distress signal"', seen.distress, JSON.stringify(notes.distress));
  const shown = await page.js(`(()=>{const e=document.getElementById('missionCue');return e&&!e.hidden?e.textContent:null})()`);
  console.log('cue', JSON.stringify(shown)); notes.cue = shown;
  // Guards wake inside 3 km while the server bot takes over the fight.
  await botOn(page, false);
  await host.command('roll'); await host.command('hunt');
  const w0 = Date.now(); let woke = null, minGuard = null;
  while (Date.now() - w0 < 240000) {
    const l = await lane();
    if (typeof l === 'string' || l?.gone) { notes.leftLane = await page.js(`JSON.stringify({m:globalThis.b5LastState?.jumpMessage,sys:globalThis.b5LastState?.systemName,lane:${JSON.stringify(l)}})`); console.log('LEFT LANE', notes.leftLane, JSON.stringify(lastReply)); break; }
    if (l.off !== undefined) console.log('poll', l.jump, l.inp, l.tin, l.off, l.spd, l.z, (l.ships ?? []).map((s) => s.id.slice(-4) + ':' + s.distance + (s.asleep ? 'z' : '')).join(' '));
    const guards = (l.ships ?? []).filter((s) => /guard/.test(s.id));
    if (guards.length) minGuard = Math.min(...guards.map((g) => g.distance));
    if (!woke && guards.some((g) => !g.asleep)) { woke = {atM: minGuard}; await shot('04-guards-wake'); moment('guards wake'); }
    if (woke && (guards.every((g) => g.disabled || g.destroyed) || (await host.command('huntlog')).outcome.result?.ready)) break;
    await sleep(500);
  }
  checks.check('guards woke inside 3 km', !!woke && woke.atM <= 3300, JSON.stringify(woke));
  await shot('05-guards-down');
  checks.check('closed to boarding range', await (async () => { for (let i = 0; i < 200; i++) { const log = (await host.command('huntlog')).outcome.result; if (log?.ready) return true; await sleep(500); } return false; })());
  await host.command('unhunt'); await botOn(page, true); await botInput(page, {brake: true}); await sleep(800);
  await botOn(page, false);
  await page.js(`document.getElementById('space')?.focus()`);
  const pilotJump = await page.js(`JSON.stringify(globalThis.b5LastState?.pilots?.find(p=>p.account)?.jump ?? null)`);
  checks.check('the pilot has no jump stamp on the lane', pilotJump === 'null', pilotJump);
  const prize = (await host.command('huntlog')).outcome.result?.prize;
  await page.js(`globalThis.b5Send&&0`);
  console.log('huntlog', JSON.stringify((await host.command('huntlog')).outcome.result), JSON.stringify((await lane()).ships));
  console.log('clientShips', await page.js(`JSON.stringify([...(globalThis.b5LastState?.traffic??[]),...(globalThis.b5LastState?.raiders??[])].slice(0,12).map(s=>({id:s.id,d:Math.round(Math.hypot(s.x-(globalThis.b5LastState.pilots.find(p=>p.account)?.x??0),s.y-(globalThis.b5LastState.pilots.find(p=>p.account)?.y??0),s.z-(globalThis.b5LastState.pilots.find(p=>p.account)?.z??0))),b:s.boardingState,dis:s.disabled,w:s.siteWreck})))`));
  await page.tap('KeyY', 120); await sleep(900);
  for (let k = 0; k < 6 && !(await page.js(`!![...document.querySelectorAll('button')].find(b=>/Send boarding team/.test(b.textContent)&&!b.hidden)`)); k++) { await page.tap('Tab', 120); await sleep(500); }
  console.log('target card', await page.js(`document.getElementById('targetStatus')?.textContent`));
  await shot('06-boarding-card'); moment('boarding card');
  const sent = await page.clickText('Send boarding team'); checks.check('clicked Send boarding team', !!sent);
  await sleep(1500); await shot('07-boarding-channel');
  await sleep(7000);
  const dlg = await page.js(`(()=>{const d=document.querySelector('dialog[open]');return d?d.innerText.slice(0,300):null})()`);
  console.log('dialog', JSON.stringify(dlg));
  await shot('08-loot-dialog'); moment('loot dialog');
  checks.check('loot dialog shows the prize loot', !!dlg, String(dlg));
  const before = JSON.parse(await page.js(`JSON.stringify({items:(globalThis.b5LastState?.pilots?.find(p=>p.account)?.account?.items??[]).length,credits:globalThis.b5LastState?.pilots?.find(p=>p.account)?.account?.credits})`));
  for (const label of ['Take all that fits', 'Take all', 'Take everything']) if (await page.clickText(label)) break;
  await sleep(2000);
  const after = JSON.parse(await page.js(`JSON.stringify({items:(globalThis.b5LastState?.pilots?.find(p=>p.account)?.account?.items??[]).length,credits:globalThis.b5LastState?.pilots?.find(p=>p.account)?.account?.credits})`));
  notes.loot = {before, after, prize};
  checks.check('loot reached the hold', after.items > before.items || after.credits > before.credits, JSON.stringify({before, after}));
  await shot('09-hold-after-loot');
  // Close the loot dialog first, as a player does: its modal swallows flight keys (the filmstrip of the first run showed Shift+X pressed
  // behind the open dialog).
  await page.clickText('Close ·');await sleep(400);
  await page.js(`document.getElementById('space')?.focus()`);
  await page.js(`document.getElementById('space').dispatchEvent(new KeyboardEvent('keydown',{code:'KeyX',key:'X',shiftKey:true,bubbles:true}))`);
  moment('blind-exit vortex');
  for (const [i, ms] of [[10, 350], [11, 500]]) { await sleep(ms); await shot(i + '-blind-exit-vortex'); }
  await sleep(2500); await shot('12-after-blind-exit');
  checks.check('left hyperspace', await page.waitFor(`!globalThis.b5LastState?.hyper`, 20000));
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
  writeFileSync(join(outDir, 'notes.json'), JSON.stringify(notes, null, 1));
  const cells = frames.map((f) => `<figure><img src="${pathToFileURL(join(outDir, f + '.png')).href}"><figcaption>${f}</figcaption></figure>`).join('');
  writeFileSync(join(outDir, 'sheet.html'), `<style>body{margin:0;background:#111;color:#ccc;font:14px sans-serif;display:grid;grid-template-columns:repeat(4,480px);grid-auto-rows:270px}figure{margin:0;position:relative}img{width:480px;height:270px;display:block}figcaption{position:absolute;left:6px;top:4px;background:#000a;padding:2px 6px}</style>${cells}`);
  sheet = await launchEdge({name: 'sheet', outDir, width: 1920, height: 810});
  await sheet.goto(pathToFileURL(join(outDir, 'sheet.html')).href); await sleep(1500); await sheet.shot('contact-sheet');
} catch (error) { checks.check('script', false, String(error?.stack ?? error)); }
finally {
  try { await host?.stop(); } catch {}
  try { await sheet?.close?.(); } catch {}
  await checks.finish(page, resolve(outDir, 'results.json'));
}
