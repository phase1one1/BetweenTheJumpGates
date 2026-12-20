// Headless Edge: fly a whole two-jump escort contract beside its freighters in the real game (owner 2026-12-19: the freighters stop at the station on the
// way, fly at their own speed and call the jump together). Writes filmstrips of each step and flight.json with one row a second.
// Usage: node tools/validation/convoy-stop-flight-edge.mjs <port> [outDir]      (port from your assigned range; default outDir .tmp/convoy-stop-flight)
import {writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {startFilmstrip} from './lib/filmstrip.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/convoy-stop-flight');
const secrets = [], checks = createChecks(secrets), rows = [];
let page, staging, film;
try {
  page = await launchEdge({name: 'convoy-stop-flight', outDir, width: 1280, height: 720});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/convoy-stop-flight-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  checks.check('joined', await joinAsPilot(page, staging.url, 'Convoy flight'));
  film = await startFilmstrip(page, {outDir: join(outDir, 'filmstrips'), secrets});
  const accepted = (await staging.command('accept', {year: 2259}))?.outcome?.result;
  checks.check('accepted a two-jump contract with several freighters', accepted?.ok === true && accepted.route?.length === 3, JSON.stringify(accepted));
  const [, middle, last] = accepted.route;
  await page.waitFor(`!!globalThis.b5LastState?.missionSystem?.active`, 15000);
  await staging.command('fly');
  const said = new Set(), seen = {}, t0 = Date.now(); let key = '', clicked = 0, state;
  while (Date.now() - t0 < 900000) {
    await sleep(1000);
    state = (await staging.command('status').catch(() => null))?.state; if (!state) continue;
    const t = Math.round((Date.now() - t0) / 1000), line = await page.js(`globalThis.b5LastState?.missionSystem?.active?.objectives?.[0]?.progress??null`);
    const fresh = state.hails.filter((hail) => !said.has(hail.id)); fresh.forEach((hail) => said.add(hail.id));
    rows.push({t, ...state, hails: fresh, line});
    const word = state.ships.map((ship) => ship.state).join(), now = state.node + '|' + word + '|' + state.packs.map((pack) => pack.name + (pack.left ? '' : ' beaten')).join();
    if (now !== key) { key = now; seen[state.node] = true; film.moment(state.node + ' ' + (state.ships[0]?.state ?? '') + ' t' + t); }
    if (state.stage !== 'active') break;
    if (!state.jumping && state.pilotSystem === state.system && state.ships.filter((ship) => !ship.lost).every((ship) => ship.atGate) && t - clicked > 6
      && await page.js(`!document.querySelector('#dock')?.hidden && !document.querySelector('#dock')?.disabled && /jump/i.test(document.querySelector('#dock')?.textContent??'')`)) { clicked = t; await page.click('#dock'); }
  }
  const inMiddle = rows.filter((row) => row.system === middle && row.node === 'leg1'), top = Math.max(...rows.flatMap((row) => row.ships.map((ship) => ship.speed)));
  checks.check('the contract ends in success', state?.stage === 'success', JSON.stringify({stage: state?.stage, node: state?.node, t: rows.at(-1)?.t}));
  checks.check('the freighters fly at their own speed', top >= 150, top + ' m/s');
  checks.check('they stop at the station on the way', inMiddle.some((row) => row.ships.every((ship) => ship.lost || ship.state === 'stopped')));
  checks.check('they reach the last system', rows.some((row) => row.system === last));
  checks.check('no freighter is lost on a leg without raiders', rows.filter((row) => row.node === 'leg0').every((row) => row.ships.every((ship) => !ship.lost)));
  const ends = rows.filter((row) => row.node === 'leg2'), names = new Set(rows.flatMap((row) => row.packs.map((pack) => pack.name)));
  checks.check('raiders come in both systems after the first, and once more at the rendezvous', ['ambush1', 'ambush2', 'ambush2b'].every((name) => names.has(name)), [...names].join());
  checks.check('no berth opens while raiders are left', ends.filter((row) => row.packs.some((pack) => pack.system === last && pack.left)).every((row) => row.stage === 'active'));
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
  await sleep(2000);
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
writeFileSync(join(outDir, 'flight.json'), JSON.stringify(rows));
staging?.stop();
await checks.finish(page, 'results.json');
