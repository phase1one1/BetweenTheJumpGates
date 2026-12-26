// Films 2.1 in a real client build: the five mage ships at the gate, one that leaves during the bait, the chase and Elric's farewell.
// Usage: node tools/validation/geometry-flight-edge.mjs <port> [outDir]    (builds the client into outDir/client)
import {join, resolve} from 'node:path';
import {writeFileSync} from 'node:fs';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
import {startFilmstrip} from './lib/filmstrip.mjs';
const port = Number(process.argv[2]);
if (!port) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/geometry-flight');
const secrets = [], checks = createChecks(secrets), c = checks.check, log = [];
let page, staging, film;
try {
  const root = await buildClient(join(outDir, 'client'));
  page = await launchEdge({name: 'geometry', outDir, width: 1280, height: 720});
  staging = await startStagingHost({script: 'tools/validation/geometry-flight-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  const report = async () => (await staging.command('report')).state;
  c('joined', await joinAsPilot(page, staging.url, 'Decoy'));
  const staged = await staging.command('stage');
  c('staged at the launch', staged.outcome.ok, JSON.stringify(staged.outcome));
  film = await startFilmstrip(page, {outDir: join(outDir, 'filmstrips'), secrets});
  await sleep(6000); await page.shot('five-at-the-gate');
  let state = await report();
  c('five mage ships wait at the gate', state.mages.length === 5 && state.mages.every((ship) => ship.held), JSON.stringify(state.mages));
  await film.moment('five ships wait at the gate');
  await staging.command('fly');
  const seen = new Set(), once = (key, label) => { if (!seen.has(key)) { seen.add(key); void film.moment(label); return true; } return false; };
  for (let i = 0, node = null; i < 330; i++) {
    await sleep(1000); state = await report(); log.push(state);
    if (state.node !== node) { node = state.node; if (node === 'bait') once('bait', 'the hunters come'); if (node === 'chase') once('chase', 'the trick is over'); if (node === 'gather') once('gather', 'the way back'); }
    for (const ship of state.mages) if (ship.running && once('go:' + ship.group + ship.name, state.node + ': ' + ship.name + ' of ' + ship.group + ' leaves, ' + state.pilot.toQueue + ' m away')) await page.shot('leaving-' + seen.size);
    if (state.node === 'chase' && state.elapsed > 12) once('chase-fight', 'the chase at the gate');
    if (state.node === 'sight' && state.elapsed > 12) once('farewell', 'Elric says goodbye');
    if (['coat', 'lost', 'late'].includes(state.node) || state.stage !== 'active') break;
  }
  c('the flight reached the ramp', state.node === 'coat', state.node);
  await sleep(5000); await film.stop(); film = null; await sleep(1000);// the strips capture at half size
  await staging.command('dock');
  const card = '#missionDock .mission-scene-card', shows = (title) => page.waitFor(`document.querySelector(${JSON.stringify(card)})?.innerText.toLowerCase().includes(${JSON.stringify(title.toLowerCase())})`, 15000);
  const openScene = async (title) => { await sleep(1500); await page.click('#portServices button[data-service^="scene:"]'); const ok = await shows(title); await sleep(1500); return ok; };
  c('Londo stands at the ramp', await openScene('Something on the coat')); await page.shot('card-londo');
  await page.js(`[...document.querySelectorAll(${JSON.stringify(card + ' button')})].find((button) => button.innerText.includes('Nothing on your face'))?.click()`);
  c('the box opens', await openScene('The box')); await page.shot('card-box');
  c('no page errors', page.errors.length === 0, page.errors[0]);
  await sleep(6000);
} catch (error) { c('script', false, String(error?.stack ?? error)); }
finally {
  try { await staging?.command('stop'); } catch { /* already gone */ }
  const steps = {}; for (const row of log) steps[row.node] = Math.max(steps[row.node] ?? 0, row.elapsed);
  writeFileSync(join(outDir, 'notes.json'), JSON.stringify({steps, log}, null, 1));
  console.log('seconds per step ' + JSON.stringify(steps));
  if (page) await checks.finish(page, 'results.json');
  staging?.stop();
}
