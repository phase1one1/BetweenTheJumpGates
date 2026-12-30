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
const TOWN = [['approach', [190, 150, 400], [10, 10, -60]], ['above', [12, 520, 330], [12, 0, -10]], ['final', [36, 60, 120], [12, 16, -160]]];
const FARM = [['approach', [190, 130, 330], [10, 10, -40]], ['above', [12, 380, 240], [12, 0, -10]], ['final', [36, 50, 100], [40, 10, -160]]];
const SMALL = [['approach', [150, 100, 240], [10, 8, -30]], ['above', [12, 230, 140], [12, 0, -10]], ['final', [40, 44, 90], [20, 10, -120]]];
const HIGH = [['high', [0, 3000, 10], [0, 0, 0]]];
const works = (state, ids) => Object.fromEntries(ids.map((id) => [id, state]));
const views = [
  ['narn', 'narn-surface', 'narn', TOWN],
  ['narn', 'narn-surface', 'narn-occupied', TOWN, {flag: 'canon.narnSurrender', value: true}],
  ['narn', 'narn-surface', 'narn-freed', TOWN, {flag: 'canon.narnFreed', value: true}],
  ['narn', 'narn-surface', 'narn-half', TOWN, {flag: 'canon.narnFreed', value: true}, {portId: 'narn-surface', works: works('repaired', ['water', 'market'])}],
  ['narn', 'narn-surface', 'narn-rebuilt', TOWN, {flag: 'canon.narnFreed', value: true}, {portId: 'narn-surface', works: works('repaired', ['water', 'market', 'homes', 'council', 'temple'])}],
  ['coriana', 'coriana-surface', 'coriana', FARM],
  ['coriana', 'coriana-surface', 'coriana-hit', FARM, null, {portId: 'coriana-surface', works: {homes: 'burning', fields: 'ruined', relay: 'ruined'}}],
  ['coriana', 'coriana-surface', 'highcoriana', HIGH], ['minbar', 'minbar-port', 'highminbar', HIGH],
  ['outer_veil', 'outer_veil-port', 'refuge', SMALL],
  ['minbar', 'minbar-surface', 'minbar', TOWN],
  ['minbar', 'minbar-surface', 'minbar-hit', TOWN, null, {portId: 'minbar-surface', works: {healing: 'burning', temple: 'ruined', workers: 'repaired'}}],
  ['epsilon', 'surface', 'epsilon'],
  // Either side of the distance at which a town is drawn simply (apps/client/city-level.mjs).
  ['minbar', 'minbar-surface', 'orbit', [['whole', [0, 3600, 900], [0, 0, 0]], ['simple', [0, 3900, 975], [0, 0, 0]]], undefined, {portId: 'minbar-surface', works: {}}],
  ['centauri_prime', 'centauri_prime-surface', 'orbitpalace', [['whole', [0, 3700, 900], [0, 0, -100]], ['simple', [0, 4300, 1050], [0, 0, -100]]]],
  ['minbar', 'minbar-surface', 'temple', [['near', [-168, 80, -128], [-212, 44, -196]]], undefined, {portId: 'minbar-surface', works: {}}],
  ['minbar', 'minbar-surface', 'roof', [['near', [38, 82, -110], [38, 28, -216]], ['over', [70, 118, -170], [34, 26, -216]]], undefined, {portId: 'minbar-surface', works: {healing: 'burning', temple: 'burning'}}, [{name: 'House of healing', x: 38, z: -216, up: 15, hullId: 'rescue-roof'}]],
  ['narn', 'narn-surface', 'street', [['near', [250, 95, 190], [352, 18, 120]], ['over', [352, 170, 330], [352, 10, 120]]], {flag: 'canon.narnSurrender', value: true}, undefined, [{name: 'Mast', x: 352, z: 120, up: 23, hullId: 'signal-mast'}, ...[[-70, -28], [-70, 40], [0, 74], [70, 40], [70, -28], [0, -68]].map(([x, z]) => ({name: 'House', x: 352 + x, z: 120 + z, up: 5, hullId: 'ground-house'})), {name: 'Lamp', x: 422, z: 160, up: 12.5, hullId: 'roof-lamp'}]],
  ['new_harbor', 'harbor-surface', 'harbor', SMALL],
  ['meridian_spur', 'spur-surface', 'spur', SMALL],
  ['centauri_prime', 'centauri_prime-surface', 'palace', PALACE],
  ['centauri_prime', 'centauri_prime-surface', 'palace-burning', PALACE.slice(0, 2), {flag: 'ch5.palace', value: 'burning'}],
  ['centauri_prime', 'centauri_prime-surface', 'palace-after', PALACE.slice(0, 2), {flag: 'canon.centauriWithdrawn', value: true}],
].filter((view) => !only || view[2].startsWith(only));
try {
  const root = await buildClient(join(outDir, label + '-client'));
  staging = await startStagingHost({script: 'tools/validation/planet-site-host.mjs', port, staticRoot: root, controlDir: join(outDir, label + '-control')});
  secrets.push(...staging.secrets);
  page = await launchEdge({name: 'planet-site', outDir, width: 1280, height: 800});
  const bare = `const s=document.createElement('style');s.textContent='body *{visibility:hidden!important}canvas{visibility:visible!important}';document.head.append(s);1`;
  checks.check('joined', await joinAsPilot(page, staging.url, 'Site review'));
  if (process.argv[6] === 'bare') await page.js(bare); // the place without the flight display
  for (const [system, siteId, tag, shots = KILO, flag, districts, rows] of views) {
    if (flag) await staging.command('flag', flag);
    if (districts) await staging.command('districts', districts);
    if (rows) await staging.command('buildings', {portId: siteId, rows});
    for (const [name, pos, look] of shots) {
      const r = await staging.command('stage', {system, siteId, pos, look});
      checks.check(`staged ${tag} ${name}`, r.outcome?.ok !== false, JSON.stringify(r.outcome));
      await sleep(2500);
      await page.shot(`${label}-${tag}-${name}`);
    }
  }
  if (process.argv[6] === 'desk') { // the port screen of Narn: hand goods over, then the rebuilt city's kitchen
    const shot = async (name) => { await sleep(900); await page.shot(`${label}-desk-${name}`); };
    await staging.command('flag', {flag: 'canon.narnFreed', value: true});
    await staging.command('dock', {system: 'narn', portId: 'narn-surface', cargo: {'machine-spares': 6, 'circuit-modules': 3, 'preserved-food': 2}});
    await sleep(2500); await shot('ruins');
    await page.js(`document.querySelector('.rebuild-need button:not(:disabled)').click();1`); await shot('handed');
    await page.js(`document.querySelector('.rebuild-need button:not(:disabled)').click();1`); await shot('water');
    await staging.command('districts', {portId: 'narn-surface', works: works('repaired', ['market', 'homes', 'council', 'temple'])});
    await sleep(2500);
    for (const tab of ['bar', 'market', 'missions']) { await page.js(`document.querySelector('[data-service="${tab}"]').click();1`); await shot(tab); }
  }
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, label + '-results.json');
