// 4.1's strike on Ventari as a pilot on the lane sees it: the planet-killer across the sun, the charge, the break, and its way out.
// Headless Edge at 1280x720 with the game's own camera and HUD, one filmstrip per moment. The pilot waits on the lane; the mission runs by itself.
// Usage: node tools/validation/apotheosis-strike-edge.mjs <port> [outDir]
import {join, resolve} from 'node:path';
import {writeFileSync} from 'node:fs';
import {createChecks, launchEdge, redact, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
import {startFilmstrip} from './lib/filmstrip.mjs';
import {planetBody} from '../../packages/sim/planet-flight.mjs';
import {systemStar} from '../../packages/sim/system-bodies.mjs';
const port = Number(process.argv[2]);
if (!port) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/apotheosis-strike');
const secrets = [], checks = createChecks(secrets), c = checks.check, log = [];
const lane = [3500, 740, 3250], sun = systemStar('kar_desh_belt').direction, far = Math.hypot(...sun);
const toSun = lane.map((v, i) => Math.round(v + sun[i] / far * 9000)), station = [-1852, 2182, -1456], middle = [planetBody.x, planetBody.y, planetBody.z].map((v, i) => Math.round((v + station[i]) / 2));
// Seconds after the lift: where the pilot looks, and what the moment is called. `struck`: seconds of the strike itself.
const looks = [[0, toSun], [44, middle]];
const moments = [[7, 'the camera shows it'], [14, 'across the sun'], [22, 'the sun is gone'], [34, 'still in its shadow'], [58, 'it has stopped']];
const struck = [[4, 'the charge'], [8.6, 'the beam'], [13, 'the crust fails'], [16.5, 'Ventari breaks'], [23, 'the front'], [32, 'the field']];
let page, staging, film;
try {
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/apotheosis-lane-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  page = await launchEdge({name: 'strike', outDir, width: 1280, height: 720});
  secrets.push(...staging.secrets);
  c('joined', await joinAsPilot(page, staging.url, 'Strike check', {focus: true}));
  let state = (await staging.command('setup')).state;
  for (let i = 0; i < 120 && state?.node !== 'eclipse'; i++) { await staging.command('advance'); await sleep(900); state = (await staging.command('report')).state; }
  c('reached the lift', state?.node === 'eclipse', JSON.stringify(state));
  await staging.command('watch', {at: lane, toward: toSun});
  film = await startFilmstrip(page, {outDir: join(outDir, 'filmstrips'), secrets});
  const begun = Date.now(), now = () => (Date.now() - begun) / 1000;
  while (now() < 118 && (looks.length || moments.length || struck.length)) {
    if (looks.length && now() >= looks[0][0]) await staging.command('watch', {at: lane, toward: looks.shift()[1]});
    if (moments.length && now() >= moments[0][0]) { const [, label] = moments.shift(); film.moment(label); await page.shot(String(Math.round(now())).padStart(3, '0') + '-' + label.replaceAll(' ', '-')); }
    if (struck.length && (log.at(-1)?.shade?.strike ?? 0) >= struck[0][0]) { const [, label] = struck.shift(); film.moment(label); await page.shot(String(Math.round(now())).padStart(3, '0') + '-' + label.replaceAll(' ', '-')); }
    const row = (await staging.command('report')).state; log.push({t: Math.round(now() * 10) / 10, node: row?.node, elapsed: row?.elapsed, shade: JSON.parse(await page.js(`JSON.stringify((()=>{const s=globalThis.b5LastState;return s?{strike:s.bodyStrikes?.[0]?.age??null,gone:!!s.bodyShattered}:null;})())`))});
    await sleep(400);
  }
  c('the strike was seen from the lane', log.some((row) => row.shade?.strike > 10), JSON.stringify(log.filter((row) => row.shade?.strike).slice(0, 1)));
  c('the planet stays broken', !!log.at(-1)?.shade?.gone, JSON.stringify(log.at(-1)));
  c('no page errors', page.errors.length === 0, page.errors.slice(0, 2).join(' | '));
  writeFileSync(join(outDir, 'page-errors.txt'), [...new Set(page.errors.map((e) => redact(e, secrets)))].slice(0, 40).join('\n---\n'));
  writeFileSync(join(outDir, 'strike-log.json'), JSON.stringify(log, null, 1));
} catch (error) { c('script', false, String(error?.stack ?? error)); }
finally { try { await film?.stop(); } catch {} staging?.stop(); }
await checks.finish(page, 'results.json');
