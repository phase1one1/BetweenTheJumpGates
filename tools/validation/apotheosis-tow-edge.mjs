// 4.1's tow on film: the pilot beats the raiders, takes Night Scale's line and brings her to the gate while Ventari burns behind them.
// Headless Edge at 1280x720, one filmstrip per moment. The server flies, by the objective marker.
// Usage: node tools/validation/apotheosis-tow-edge.mjs <port> [outDir]
import {join, resolve} from 'node:path';
import {writeFileSync} from 'node:fs';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
import {startFilmstrip} from './lib/filmstrip.mjs';
const port = Number(process.argv[2]);
if (!port) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/apotheosis-tow');
const secrets = [], checks = createChecks(secrets), c = checks.check, log = [];
let page, staging, film;
try {
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/apotheosis-lane-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  page = await launchEdge({name: 'tow', outDir, width: 1280, height: 720});
  secrets.push(...staging.secrets);
  c('joined', await joinAsPilot(page, staging.url, 'Tow check', {focus: true}));
  let state = (await staging.command('setup', {loadout: 'white-star-ranger'})).state;
  for (let i = 0; i < 120 && state?.node !== 'eclipse'; i++) { await staging.command('advance'); await sleep(900); state = (await staging.command('report')).state; }
  c('reached the lift', state?.node === 'eclipse', JSON.stringify(state));
  await staging.command('tow', {});
  film = await startFilmstrip(page, {outDir: join(outDir, 'filmstrips'), secrets});
  const seen = new Set(), once = async (key, label, extra) => { if (seen.has(key)) return; seen.add(key); film.moment(label); await extra?.(); };
  let held = 0, drops = 0, hud = '';
  for (let i = 0; i < 200; i++) {
    const s = (await staging.command('report')).state, t = s?.elapsed; log.push(s);
    if (!s || !['eclipse', 'shot', 'run'].includes(s.node)) { await sleep(500); if (s?.node === 'tally') { await once('strike', 'the count'); await sleep(7000); } break; }
    if (['shot', 'run'].includes(s.node)) {
      const by = !!s.tow?.by; if (by) held++; drops = s.tow?.drops ?? drops;
      await once('dead', 'the drive dies', async () => { hud = await page.js('document.body.innerText'); });
      if (by) await once('line', 'on the line', async () => { await sleep(3500); await page.shot('line-from-astern'); hud += await page.js('document.body.innerText'); });
      if (by && s.node === 'shot' && t >= 15) await once('look', 'looking back at Ventari', async () => { await page.keyDown('Semicolon'); await sleep(4000); await page.shot('looking-back'); });
      if (seen.has('look') && s.node === 'run') await once('front', 'Ventari has broken; from ahead of her', async () => { await page.shot('looking-back-after'); await page.keyUp('Semicolon'); await staging.command('tow', {lead: true}); });
      if (s.node === 'run' && t >= 15) await once('late', 'nearly at the gate', async () => { await page.shot('late'); });
      if (s.ships.find((row) => row.name.endsWith('Night Scale'))?.through) await once('home', 'Night Scale goes through');
    }
    await sleep(700);
  }
  const last = log.filter(Boolean).at(-1);
  c('the objective says what to do', /needs a tow/i.test(hud) && /within 350 m/i.test(hud), '');
  c('she was taken on the line and never dropped', held > 5 && drops === 0, 'reports on the line ' + held + ', drops ' + drops);
  c('she got through', last?.count === 'full', JSON.stringify(last));
  c('no page errors', page.errors.length === 0, page.errors.slice(0, 2).join(' | '));
  writeFileSync(join(outDir, 'tow-log.json'), JSON.stringify(log, null, 1));
} catch (error) { c('script', false, String(error?.stack ?? error)); }
finally { try { await film?.stop(); } catch {} staging?.stop(); }
await checks.finish(page, 'results.json');
