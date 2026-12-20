// Two friends on one beam lane in the real UI (owner 2026-12-05: the friend was "an orange diamond moving along the beacon line", and the
// leftover "Jump with wing" button). Staging host: coop-lane-host.mjs. Two Edge pages join, both sit at the gate (no wing jump controls),
// leave together, and each page draws the other's hull beside its own on the lane.
// Usage: node tools/validation/coop-lane-edge.mjs <port> [outDir]
import {join, resolve} from 'node:path';
import {launchEdge, createChecks, sleep} from './lib/edge.mjs';
import {buildClient, startStagingHost, joinAsPilot} from './lib/host.mjs';
import {startFilmstrip} from './lib/filmstrip.mjs';

const port = Number(process.argv[2]);
if (!port) throw Error('Pass a disposable test port.');
const outDir = resolve(process.argv[3] ?? '.tmp/coop-lane');
const secrets = [], checks = createChecks(secrets);
let host, a, b, film;
const friendOf = (page) => page.js(`(()=>{const s=globalThis.b5LastState;if(!s)return null;
  const me=s.pilots?.find(p=>p.account?.credits!==undefined&&p.laneFlight)??s.pilots?.[0];
  const other=s.pilots?.find(p=>p!==me);
  return {lane:s.hyper?.state??null,ids:(s.pilots??[]).map(p=>p.id),friend:other?{dx:Math.round(other.x-me.x),dz:Math.round(other.z-me.z),jump:other.jump??null,name:other.name}:null};})()`);
try {
  const root = await buildClient(join(outDir, 'client'));
  host = await startStagingHost({script: 'tools/validation/coop-lane-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...host.secrets);
  a = await launchEdge({name: 'coop-lane-a', outDir: join(outDir, 'a'), width: 1280, height: 720});
  b = await launchEdge({name: 'coop-lane-b', outDir: join(outDir, 'b'), width: 1280, height: 720});
  film = await startFilmstrip(a, {outDir: join(outDir, 'filmstrips')});
  checks.check('pilot A joined', await joinAsPilot(a, host.url, 'Friend A'));
  checks.check('pilot B joined', await joinAsPilot(b, host.url, 'Friend B'));
  await sleep(1500);
  await host.command('prep');
  console.log('atGate', JSON.stringify((await host.command('atGate', {destination: 'gorash'})).outcome));
  await sleep(2500);
  const panel = await a.js(`(()=>{const d=document.getElementById('dock');return {wing:!!document.getElementById('wingJumpControls')||/Jump with wing/.test(document.body.innerText),dock:d&&!d.hidden?d.textContent:null};})()`);
  await a.shot('00-at-gate');
  film.moment('at the gate');
  checks.check('No "Jump with wing" controls at the gate', panel.wing === false, JSON.stringify(panel));
  await host.command('go');
  checks.check('A on the lane', await a.waitFor(`globalThis.b5LastState?.hyper?.state==='lane'`, 90000));
  checks.check('B on the lane', await b.waitFor(`globalThis.b5LastState?.hyper?.state==='lane'`, 90000));
  const lanes = (await host.command('lane')).outcome.result;
  checks.check('One shared lane', lanes.length === 2 && lanes[0].instance && lanes[0].instance === lanes[1].instance, JSON.stringify(lanes));
  await sleep(3000);
  film.moment('on the lane together');
  for (const [name, page] of [['A', a], ['B', b]]) {
    const view = await friendOf(page);
    checks.check(name + ' gets the friend as a ship beside it', view?.friend && !view.friend.jump && Math.abs(view.friend.dz) < 400 && Math.abs(view.friend.dx) < 400, JSON.stringify(view));
    await page.shot('01-lane-' + name);
  }
  await sleep(10000);
  const later = await friendOf(a);
  checks.check('Still together 10 s later', later?.friend && Math.abs(later.friend.dz) < 400, JSON.stringify(later));
  await a.shot('02-lane-A-later');
  checks.check('No browser errors', a.errors.length === 0 && b.errors.length === 0, a.errors[0] ?? b.errors[0]);
} catch (error) {
  checks.check('Scenario reached its assertions', false, error.message);
} finally {
  try { await film?.stop?.(); } catch {}
  try { await b?.close?.(); } catch {}
  try { await host?.stop(); }
  finally { await checks.finish(a, join(outDir, 'results.json')); }
}
