// Headless Edge frames of the per-system sky (apps/client/system-sky.js and planet-body.js): Sol with Earth and Luna, Mars from far and near,
// Luna close up, Epsilon III (the only planet there), one non-canon extra body (Tau Ceti f), the configured stars and one hyperspace frame.
// Bodies that content no longer holds are skipped, so the same script makes before and after frames. 1280x720.
// Usage: node tools/validation/system-sky-edge.mjs <port> [outDir] [view,view...]   (builds the client into outDir/client)
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
import {systemBodies, systemStar} from '../../packages/sim/system-bodies.mjs';
import {createWorld} from '../../packages/sim/flight.mjs';
import {gatePoint} from '../../packages/sim/gate-frame.mjs';
const port = Number(process.argv[2]);
if (!port) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/system-sky');
const secrets = [], checks = createChecks(secrets), c = checks.check;
const root = await buildClient(join(outDir, 'client'));
const [earth, luna, mars] = systemBodies('sol');
const mid = [(earth.x + luna.x) / 2, (earth.y + luna.y) / 2, (earth.z + luna.z) / 2].map(Math.round);
const at0 = [0, 300, -1200]; // clear of every station, nose toward the star
const toStar = (id, d = 10000) => systemStar(id).direction.map((v, i) => Math.round(at0[i] + v * d));
const point = body => [body.x, body.y, body.z];
// A spot `gap` metres off the body's surface, on the side toward the system centre, looking at the body.
const near = (body, gap) => { const p = point(body), reach = Math.hypot(...p); return p.map(v => Math.round(v * (1 - (body.radius + gap) / reach))); };
const views = [
  ['sol-earth-luna', 'sol', at0, mid],
  ['sol-mars-far', 'sol', at0, point(mars)],
  ['sol-star', 'sol', at0, toStar('sol')],
  ['sol-mars', 'sol', near(mars, 4000), point(mars)],
  ['sol-luna-close', 'sol', near(luna, 2500), point(luna)],
  ['epsilon-iii', 'epsilon', at0, point(systemBodies('epsilon')[0])],
  ['epsilon-star', 'epsilon', at0, toStar('epsilon')],
  ['vega-star', 'meridian_spur', at0, toStar('meridian_spur')],
  ['proxima-star', 'proxima', at0, toStar('proxima')],
];
const epsilonB = systemBodies('epsilon').find(b => !b.primary);
if (epsilonB) views.push(['epsilon-extra-planet', 'epsilon', at0, point(epsilonB)]); // before frames only
const tauCetiF = systemBodies('wayfarer').find(b => !b.primary);
if (tauCetiF) views.push(['wayfarer-extra', 'wayfarer', near(tauCetiF, 4000), point(tauCetiF)]);
const vegaIv = systemBodies('meridian_spur').find(b => !b.primary);
if (vegaIv) views.push(['vega-extra', 'meridian_spur', near(vegaIv, 4000), point(vegaIv)]);
// Looking up a gate from short of its throat, with the planet in view: Epsilon (Babylon 5) and Sol.
const gateView = id => { const g = createWorld(id).gate; return [id + '-gate', id, gateAt(g, 1400).map(Math.round), gateAt(g, 0).map(Math.round)]; };
function gateAt(g, back) { const p = gatePoint(g, 0, 0, -back); return [p.x, p.y, p.z]; } // `back` metres down the gate axis on its inner side
views.push(gateView('epsilon'), gateView('sol'));
const only = process.argv[4]?.split(',');
if (only) views.splice(0, views.length, ...views.filter(v => only.includes(v[0])));
let page, staging;
try {
  staging = await startStagingHost({script: 'tools/validation/system-sky-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  page = await launchEdge({name: 'sky', outDir, width: 1280, height: 720});
  secrets.push(...staging.secrets);
  c('joined', await joinAsPilot(page, staging.url, 'Sky check', {focus: false}));
  for (const [name, system, at, toward] of views) {
    const r = await staging.command('look', {system, at, toward});
    c('placed ' + name, r.outcome.ok, JSON.stringify(r.outcome));
    await sleep(3500);
    await page.shot(name);
  }
  if (only) { c('no page errors', page.errors.length === 0, page.errors.slice(0, 2).join(' | ')); throw new Error('done'); }
  const j = await staging.command('jump', {destination: 'gorash'});
  c('jump requested', j.outcome.ok, JSON.stringify(j.outcome));
  let hyper = false;
  for (let t = Date.now(); Date.now() - t < 180000 && !hyper; await sleep(1500)) hyper = await page.js(`!!window.b5HyperLook?.().active`).catch(() => false);
  c('in hyperspace', hyper, '');
  if (hyper) { await sleep(2500); await page.shot('hyperspace'); }
  c('no page errors', page.errors.length === 0, page.errors.slice(0, 2).join(' | '));
} catch (error) { if (String(error?.message) !== 'done') c('script', false, String(error?.stack ?? error)); }
finally { staging?.stop(); }
await checks.finish(page, join(outDir, 'results.json'));
