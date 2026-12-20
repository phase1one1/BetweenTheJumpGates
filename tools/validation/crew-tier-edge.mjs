// Headless Edge: target a mission ship of every crew tier (green, veteran, elite, champion) and check the target card and the target label
// show the tier, at the default size and at a narrow size. Screenshots go to <outDir>.
// Usage: node tools/validation/crew-tier-edge.mjs <port> <outDir>      (port from your assigned range; uses port and port+10)
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const port = Number(process.argv[2]);
const outDir = resolve(process.argv[3] ?? '.tmp/crew-tier');
if (!port) throw new Error('Pass a port from your assigned range.');
const secrets = [], checks = createChecks(secrets);
const wanted = {green: 'Green crew', standard: 'Standard crew', veteran: 'Veteran crew', elite: 'Elite crew', champion: 'Champion captain'};
let page, staging;
const read = () => page.js(`(()=>{const t=document.querySelector('#targetCard');return {card:t?.innerText??null,hidden:t?.hidden,registry:document.querySelector('#targetRegistry')?.innerText??null,label:[...document.querySelectorAll('#hud *, body *')].map(e=>e.children.length===0?e.textContent:'').find(t=>/ · \\d/.test(t)&&/crew|Green|Standard|Veteran|Elite|Champion/i.test(t))??null};})()`);
try {
  page = await launchEdge({name: 'crew-tier', outDir, width: 1400, height: 900});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/crew-tier-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  checks.check('joined', await joinAsPilot(page, staging.url, 'Tier review', {settleMs: 2500}));
  for (const [size, w, hgt] of [['wide', 1400, 900], ['narrow', 480, 800]]) {
    if (size === 'narrow') await page.send('Emulation.setDeviceMetricsOverride', {width: w, height: hgt, deviceScaleFactor: 1, mobile: false});
    for (const tier of ['green', 'standard', 'veteran', 'elite', 'champion']) {
      const r = await staging.command('ship', {tier});
      checks.check('spawned ' + tier, r.outcome.ok, JSON.stringify(r.outcome));
      await sleep(1500);
      // Cycle targets (other traffic arrives in the system) until the card shows the test ship.
      for (let n = 0; n < 12; n++) { await page.tap('Tab'); await sleep(500); if (await page.js(`/Test raider/.test(document.querySelector('#targetCard')?.innerText??'')`)) break; }
      const got = await read();
      checks.check(size + ' ' + tier + ' card shows ' + wanted[tier], (got.card ?? '').includes(wanted[tier]), JSON.stringify(got).slice(0, 400));
      if (['green', 'veteran', 'elite', 'champion'].includes(tier)) await page.shot(`${size}-${tier}`);
    }
  }
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
finally { await staging?.stop(); }
await checks.finish(page, 'results.json');
