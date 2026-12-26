// Headless Edge: screenshots of planet landing sites (approach and short final) in Epsilon, New Harbor and Vega.
// Usage: node tools/validation/planet-site-edge.mjs <label> <port> <outDir>     (label prefixes the shots, e.g. before / after)
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const [label, portArg, outArg, only] = process.argv.slice(2); // only: views whose tag starts with this
const outDir = resolve(outArg), port = Number(portArg);
const secrets = [], checks = createChecks(secrets); let page, staging;
const KILO = [['approach', [175, 116, 260], [-4, 13, 0]], ['final', [32, 86, -128], [-3, -18, -9]]];
const PALACE = [['approach', [150, 130, 330], [12, 50, -110]], ['final', [30, 46, 92], [12, 44, -120]], ['pad', [12, 14, 6], [12, 48, -120]], ['above', [12, 330, 60], [12, 0, -60]]];
const views = [
  ['epsilon', 'surface', 'epsilon'],
  ['new_harbor', 'harbor-surface', 'harbor'],
  ['meridian_spur', 'spur-surface', 'spur'],
  ['centauri_prime', 'centauri_prime-surface', 'palace', PALACE],
  ['centauri_prime', 'centauri_prime-surface', 'palace-burning', PALACE.slice(0, 2), {flag: 'ch5.palace', value: 'burning'}],
].filter((view) => !only || view[2].startsWith(only));
try {
  const root = await buildClient(join(outDir, label + '-client'));
  staging = await startStagingHost({script: 'tools/validation/planet-site-host.mjs', port, staticRoot: root, controlDir: join(outDir, label + '-control')});
  secrets.push(...staging.secrets);
  page = await launchEdge({name: 'planet-site', outDir, width: 1280, height: 800});
  checks.check('joined', await joinAsPilot(page, staging.url, 'Site review'));
  for (const [system, siteId, tag, shots = KILO, flag] of views) {
    if (flag) await staging.command('flag', flag);
    for (const [name, pos, look] of shots) {
      const r = await staging.command('stage', {system, siteId, pos, look});
      checks.check(`staged ${tag} ${name}`, r.outcome?.ok !== false, JSON.stringify(r.outcome));
      await sleep(2500);
      await page.shot(`${label}-${tag}-${name}`);
    }
  }
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, label + '-results.json');
