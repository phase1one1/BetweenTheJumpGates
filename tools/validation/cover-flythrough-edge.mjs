// Real-build flythrough of a stealth mission flown under cover, recorded with the 1 fps filmstrip. Windows Node, headless Edge 1280x720.
// The pilot is flown by the staging host (cover-flythrough-host.mjs); the browser shows what a player sees and answers the scenes.
//
//   node tools/validation/cover-flythrough-edge.mjs --port 3922 --out .tmp/x [--client <built dir>] [--mission ch5-veil] [--seen 1]
//
// --seen 1 lets the ship fall behind once it is hidden, until a cutter has a quarter of its scan, then slips back under cover.
// Output: filmstrips/, still-*.png, notes.json, results.json. Needs ports <port> and <port>+9.
import {join, resolve} from 'node:path';
import {existsSync, mkdirSync, writeFileSync} from 'node:fs';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
import {startFilmstrip} from './lib/filmstrip.mjs';

const arg = (name, fallback) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : fallback; };
const port = Number(arg('port')), missionId = arg('mission', 'ch5-veil'), outDir = resolve(arg('out', '.tmp/cover-fly'));
if (!(port > 0)) throw new Error('Pass --port.');
mkdirSync(outDir, {recursive: true});
const secrets = [], checks = createChecks(secrets), c = checks.check, notes = {missionId, samples: [], moments: []};
const built = arg('client') && resolve(arg('client')), root = built && existsSync(join(built, 'index.html')) ? built : await buildClient(join(outDir, 'client'));
const page = await launchEdge({name: 'cover-fly', outDir, width: 1280, height: 720});
let staging = null, film = null; const T0 = Date.now(), now = () => +((Date.now() - T0) / 1000).toFixed(1);
const mark = async (label) => { notes.moments.push({t: now(), label}); console.log(now() + ' s · ' + label); await film?.moment(label, {force: true}); };
const report = async () => (await staging.command('report', {}, 8000).catch(() => null))?.state;
const still = async () => {};// the film is full size: its frames are the stills
const until = async (test, seconds, each) => { const end = Date.now() + seconds * 1000; let last = null;
  while (Date.now() < end) { const s = await report(); if (s) { last = s; notes.samples.push({t: now(), ...s}); if (await test(s)) return s; await each?.(s); } await sleep(500); } return null; };
const choose = async (choiceId) => { await staging.command('choose', {choiceId}); await sleep(1500); };

try {
  staging = await startStagingHost({script: 'tools/validation/cover-flythrough-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  film = await startFilmstrip(page, {outDir: join(outDir, 'filmstrips'), secrets, width: 960, keep: 12, before: 5, maxMoments: 40});
  c('joined', await joinAsPilot(page, staging.url, 'Fly check'));
  const staged = await staging.command('stage', {missionId}); c('mission accepted', staged.outcome.ok, JSON.stringify(staged.outcome)); await sleep(1500); await still('errand');
  await choose('take'); await staging.command('arrive', {systemId: 'centauri_prime'}); await staging.command('fly', {}); await sleep(1500);
  await mark('arrives at Centauri Prime, flies the marker to the palace');
  let near = false;
  const landed = await until((s) => s.docked, 200, async (s) => { if (!near && s.pilot && Math.hypot(s.pilot.x + 1844, s.pilot.y - 1336, s.pilot.z - 4487) < 700) { near = true; await still('final'); await mark('final approach to the pad'); } });
  c('landed on the palace court', landed?.portId === 'centauri_prime-surface', landed?.portId); await sleep(2500); await still('ramp'); await mark('on the pad: the ramp scene');
  await choose('why'); await still('cousin'); await choose('aboard'); await sleep(1000); await still('desk-after');
  await staging.command('launch', {}); await sleep(2500); await mark('lifts off with the lady');
  const off = now(), hidden = await until((s) => s.cover?.covered || !['column', 'beneath'].includes(s.node), 60); c('gets under the column', !!hidden?.cover?.covered, JSON.stringify(hidden?.cover ?? hidden?.node));
  notes.hiddenAfter = +(now() - off).toFixed(1); 
  let strip = mark('hidden beneath the battleship');// a strip takes seconds to finish, longer than the wait for the next pass
  if (arg('seen')) {
    await staging.command('idle', {on: true});
    const seen = await until((s) => s.scan?.progress > .25 || !['column', 'beneath'].includes(s.node), 30); await staging.command('idle', {on: false});
    c('falls behind the battleship, and a cutter starts to scan', seen?.scan?.progress > .25, JSON.stringify(seen?.scan)); await mark('SEEN: a quarter of the scan');
    const back = await until((s) => s.cover?.covered || s.node === 'run', 30); c('slips back under the column', !!back?.cover?.covered, JSON.stringify(back?.scan)); await mark('hidden again');
  }
  for (const pass of [1, 2]) {
    const lit = await until((s) => s.cover?.sweep || s.node === 'run', 20); c('search lights, pass ' + pass, !!lit?.cover?.sweep, JSON.stringify(lit?.cover));
    strip = strip.then(() => mark('search lights, pass ' + pass)); await until((s) => !s.cover?.sweep, 10);// strips queue up, so none swallows the next pass
  }
  await strip;
  const run = await until((s) => s.node !== 'beneath', 40); await mark('the column turns away as one');
  c('the column turned and the run began', run?.node === 'run', run?.node); await sleep(4000); await mark('running for the gate');
  const over = await until((s) => s.systemId === 'selari_crossing', 90); c('through the gate', !!over); notes.liftToGate = +(now() - off).toFixed(1); await sleep(2500); await mark('Delta Pavonis: the Narn transport');
  const met = await until((s) => !['run', 'beneath'].includes(s.node), 120); c('meets the transport', met?.node === 'veil', met?.node); await sleep(2500); await still('veil'); await mark('the veil');
  const home = await until((s) => s.node === 'log', 300); c('lands at Babylon 5 to decide about the log', !!home); await sleep(2500); await mark('the log scene');
  await choose('delenn'); await sleep(2500); await still('result'); await mark('result');
  const last = await report(); c('hull untouched', last.pilot.hull === last.pilot.maxHull, last.pilot.hull + '/' + last.pilot.maxHull);
  c('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { c('script', false, String(error?.stack ?? error)); await still('error'); }
finally {
  try { await film?.stop(); } catch { /* flushed by finish */ }
  staging?.stop(); writeFileSync(join(outDir, 'notes.json'), JSON.stringify(notes));
}
await checks.finish(page, 'results.json');
