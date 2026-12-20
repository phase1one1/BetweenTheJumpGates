// Gate phase 2 evidence: wide external frames of each gate with its station and planet, an inner-axis frame looking out through the throat,
// and a flythrough contact sheet (undock at Babylon 5, fly to the Epsilon gate, jump).
// Usage: node tools/validation/gate-frames-edge.mjs <port> [outDir] [frames|fly|both]   (ports from your assigned range; the host uses port+9)
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startPlayHost, startStagingHost} from './lib/host.mjs';
import {BOT_HOOK, botInput, flyTo, gameState, sendMessage} from './lib/bot.mjs';
import {createWorld} from '../../packages/sim/flight.mjs';
import {gateDir, gatePoint} from '../../packages/sim/gate-frame.mjs';
import {systemBodies} from '../../packages/sim/system-bodies.mjs';
const port = Number(process.argv[2]); if (!port) throw new Error('Pass a port.');
const outDir = resolve(process.argv[3] ?? '.tmp/gate-frames'), mode = process.argv[4] ?? 'both';
const checks = createChecks(), c = (n, ok, d = '') => checks.check(n, !!ok, d);
const xyz = p => [Math.round(p.x), Math.round(p.y), Math.round(p.z)];
let page, staging, play;
try {
  if (mode !== 'fly') {
    const root = await buildClient(join(outDir, 'client'));
    staging = await startStagingHost({script: 'tools/validation/system-sky-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
    page = await launchEdge({name: 'frames', outDir, width: 1280, height: 720});
    c('joined', await joinAsPilot(page, staging.url, 'Gate frames'));
    // Evidence frames show the world only: hide every overlay that has no canvas in it.
    await page.js(`(()=>{const s=document.createElement('style');s.textContent='body>*:not(:has(canvas)):not(canvas){visibility:hidden!important}';document.head.append(s);})()`);
    for (const id of ['epsilon', 'sol', 'new_harbor']) {
      const g = createWorld(id).gate, mid = {x: g.x * .62, y: 0, z: g.z * .62};
      const planet = systemBodies(id)[0];
      // Well above and to the side of the radius, looking at the middle of the gate-to-station line.
      const side = gateDir(g, 1, 0, 0), len = Math.hypot(g.x, g.z), cam = [mid.x + side.x * 3000, 2300, mid.z + side.z * 3000];
      const r = await staging.command('look', {system: id, at: cam.map(Math.round), toward: [mid.x, 0, mid.z]});
      c('placed ' + id, r.outcome.ok); await sleep(3500); await page.shot(id + '-wide');
      console.log(id, 'gate', xyz(g), 'yaw', g.yaw, 'planet', xyz(planet), 'reach', Math.round(len));
      if (id === 'epsilon') {
        const at = gatePoint(g, 0, 0, -1500);
        await staging.command('look', {system: id, at: xyz(at), toward: xyz(gatePoint(g, 0, 0, 400))});
        await sleep(3500); await page.shot('epsilon-inner-axis');
      }
    }
    c('no page errors', page.errors.length === 0, page.errors.slice(0, 2).join(' | '));
    await page.close?.(); page = null; staging.stop(); staging = null;
  }
  if (mode !== 'frames') {
    play = await startPlayHost({port: port + 20});
    page = await launchEdge({name: 'fly', outDir, width: 1280, height: 720, hooks: [BOT_HOOK]});
    c('joined', await joinAsPilot(page, play.url, 'Gate flythrough'));
    await sleep(1500);
    let n = 0; const shot = async label => { await page.shot('fly-' + String(++n).padStart(2, '0') + '-' + label); };
    await shot('docked');
    // The pilot joins in flight beside Babylon 5 (interact here would dock), so the run starts from the join position.
    const arrived = flyTo(page, st => st.sites.find(s => s.kind === 'gate'), 240000);
    for (let i = 0; i < 12; i++) { await sleep(5000); await shot('en-route'); const st = await gameState(page); if (st?.pilots.find(p => p.account)?.speed < 20 && i > 2) break; }
    c('reached the gate', await arrived);
    await shot('at-gate');
    await sendMessage(page, 'jumpRequest', {destination: 'new_harbor'});
    for (let i = 0; i < 10; i++) { await sleep(4000); await shot('jump'); const st = await gameState(page); const me = st?.pilots.find(p => p.account); if (me && st.systemId !== 'epsilon' && !me.jump) break; }
    c('no page errors', page.errors.length === 0, page.errors.slice(0, 2).join(' | '));
  }
} catch (error) { c('script', false, String(error?.stack ?? error)); }
finally { staging?.stop(); play?.stop(); }
await checks.finish(page, join(outDir, 'results.json'));
