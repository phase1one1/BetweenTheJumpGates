// In-game evidence for the redesigned orbital ports (station models plan, batch B2): a real temporary-style staging host (real sim, real
// content), headless Edge on the built client. For each port the pilot starts docked, undocks through the real interact input, then the
// real gate autopilot (jumpRequest) flies the ship out toward the gate while frames are taken. Frames and one contact sheet go to
// the output folder (docs/reviews/evidence/, gitignored). Run with Windows Node:
//   node tools/validation/station-ports-edge.mjs <port 3950-3999> [outDir] [system,system,...]   (the first system also gets the contact sheet)
import {mkdirSync, writeFileSync} from 'node:fs';
import {join, resolve, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {launchEdge, createChecks, sleep} from './lib/edge.mjs';
import {buildClient, startStagingHost, joinAsPilot} from './lib/host.mjs';
import {BOT_HOOK, sendMessage} from './lib/bot.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const port = Number(process.argv[2]);
if (!(port >= 3950 && port <= 3999)) { console.error('Use a port from 3950-3999'); process.exit(2); }
const outDir = resolve(process.argv[3] ?? join(root, 'docs/reviews/evidence/station-b2-20261205'));
const systems = (process.argv[4] ?? 'narn,centauri_prime,proxima,carthage_reach').split(',');
mkdirSync(outDir, {recursive: true});
const work = join(root, '.tmp', 'station-ports-edge');
let host, page, failed = false;
try {
  const client = await buildClient(join(work, 'client'));
  host = await startStagingHost({script: 'tools/validation/station-ports-host.mjs', port, staticRoot: client, controlDir: join(work, 'control')});
  page = await launchEdge({name: 'station-ports', outDir, width: 1280, height: 720, hooks: [BOT_HOOK]});
  if (!await joinAsPilot(page, host.url, 'Frames')) throw new Error('did not reach flight');
  await page.shot('after-join'); if (page.errors.length) console.log('page errors', page.errors.slice(0, 4).join(' / ').slice(0, 600));
  const log = []; let sheetShots = null;
  for (const [index, system] of systems.entries()) {
    const docked = await host.command('dock', {system});
    if (!docked.outcome.ok) throw new Error('dock failed ' + docked.outcome.error);
    await sleep(2500);
    await page.shot(system + '-0-docked');
    for (const d of [420, 260]) { // the approach view: the pilot sits d metres off the berth point, nose to the station
      await host.command('view', {system, d}); await sleep(2200); await page.shot(system + '-view-' + d);
    }
    await host.command('dock', {system}); await sleep(2000);
    await page.clickText('Request departure'); await sleep(2500);
    await page.shot(system + '-1-undocked');
    await sendMessage(page, 'jumpRequest', {destination: docked.outcome.result.neighbor});
    const sheet = index === 0, frames = sheet ? 12 : 3, step = sheet ? 3500 : 5000, shots = [];
    for (let i = 0; i < frames; i++) {
      await sleep(i === 0 ? 800 : step);
      const name = system + '-' + String(i + 1).padStart(2, '0');
      await page.shot(name); shots.push(name);
      const w = await host.command('where'); log.push({system, frame: i + 1, ...w.state});
    }
    if (sheet) sheetShots = {system, shots};
  }
  if (sheetShots) {
    const {system, shots} = sheetShots;
    const html = '<body style="margin:0;background:#111;display:grid;grid-template-columns:repeat(4,320px);gap:2px">' + shots.map((n) => `<img src="${n}.png" width="320">`).join('') + '</body>';
    writeFileSync(join(outDir, 'sheet.html'), html);
    await page.goto('file:///' + join(outDir, 'sheet.html').replaceAll(String.fromCharCode(92), '/'));
    await sleep(1500);
    await page.shot(system + '-flythrough-sheet');
  }
  writeFileSync(join(outDir, 'flight-log.json'), JSON.stringify(log, null, 1));
  const hits = log.filter((r) => r.collision), minHull = Math.min(...log.map((r) => r.hullDistance ?? 1e9));
  console.log('frames', log.length, 'contacts', hits.length, 'min distance to hull', minHull);
  if (hits.length) failed = true;
} catch (error) {
  console.error(error.message); failed = true;
} finally {
  await page?.close(); host?.stop();
}
process.exit(failed ? 1 : 0);
