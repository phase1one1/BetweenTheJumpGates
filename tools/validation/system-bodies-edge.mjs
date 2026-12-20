// Headless Edge frames of the extra bodies of other systems (owner 2026-12-05): a moon near its main planet and an outer planet seen from
// near the gate, in several systems. Reuses system-sky-host.mjs. 1280x720.
// Usage: node tools/validation/system-bodies-edge.mjs <port> [outDir]   (builds the client into outDir/client)
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
import {systemBodies} from '../../packages/sim/system-bodies.mjs';
import {createWorld} from '../../packages/sim/flight.mjs';
const port = Number(process.argv[2]);
if (!port) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/system-bodies');
const secrets = [], checks = createChecks(secrets), c = checks.check;
const root = await buildClient(join(outDir, 'client'));
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const pos = body => [body.x, body.y, body.z];
// 'moon': a point to the side of the line from the primary to the moon, nose on the middle of that line (both in view).
// 'outer': a point just off the gate, nose on the planet.
const shots = [['centauri_prime', 'Selini', 'moon'], ['meridian_spur', 'Vega II-a', 'moon'], ['split_crest', 'Krindar-a', 'moon'], ['gorash', 'Gorash Minor', 'moon'],
  ['epsilon', 'Epsilon Eridani b', 'outer'], ['meridian_spur', 'Vega IV', 'outer'], ['centauri_prime', 'Kelas', 'outer'], ['proxima', 'Proxima c', 'outer'],
  ['crestfall_estate', 'Gamma Pavonis IV', 'outer'], ['riftwatch', 'Sector 14 IV', 'outer']];
const only = process.argv[4] ? process.argv[4].split(',') : null;
const views = [];
for (const [system, name, mode] of shots) {
  if (only && !only.includes(name)) continue;
  const [primary, ...extras] = systemBodies(system), body = extras.find(b => b.name === name);
  if (mode === 'moon') {
    const mid = mix(pos(primary), pos(body), 0.5), axis = pos(body).map((v, i) => v - pos(primary)[i]), n = Math.hypot(...axis);
    const side = [axis[2] / Math.hypot(axis[0], axis[2]), 0, -axis[0] / Math.hypot(axis[0], axis[2])]; // horizontal, across the line of the two
    const from = mid.map((v, i) => Math.round(v + side[i] * n * 1.4)); from[1] += 500;
    views.push([`${system}-${name.replace(/W+/g, '-')}`, system, from, mid]);
  } else {
    const gate = createWorld(system).gate;
    views.push([`${system}-${name.replace(/\W+/g, '-')}`, system, [gate.x, gate.y + 300, gate.z - 900], pos(body)]);
  }
}
let page, staging;
try {
  staging = await startStagingHost({script: 'tools/validation/system-sky-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  page = await launchEdge({name: 'bodies', outDir, width: 1280, height: 720});
  secrets.push(...staging.secrets);
  c('joined', await joinAsPilot(page, staging.url, 'Body check', {focus: false}));
  for (const [name, system, at, toward] of views) {
    const r = await staging.command('look', {system, at, toward});
    c('placed ' + name, r.outcome.ok, JSON.stringify(r.outcome));
    await sleep(3500);
    await page.shot(name);
  }
  c('no page errors', page.errors.length === 0, page.errors.slice(0, 2).join(' | '));
} catch (error) { c('script', false, String(error?.stack ?? error)); }
finally { staging?.stop(); }
await checks.finish(page, join(outDir, 'results.json'));
