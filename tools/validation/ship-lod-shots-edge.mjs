// Ship LOD evidence: one ship staged still ahead of the pilot (render-bench-host.mjs `one`), shot with the LOD on and with it forced off
// (b5ShipLod(false)) at chosen screen coverages, plus a contact sheet. Usage (Windows Node):
//   node tools/validation/ship-lod-shots-edge.mjs <port> <label> [hull,hull] [coverage,coverage] [--nobuild]
// Writes .tmp/ship-lod/<label>-*.png, <label>-sheet.png and prints each ship's level. Headless Edge uses software GL.
import {mkdirSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const port = Number(args[0]), label = args[1] ?? 'lod';
const hulls = (args[2] ?? 'starfury,octurion').split(','), coverages = (args[3] ?? '.055,.02').split(',').map(Number);
const out = resolve('.tmp/ship-lod'); mkdirSync(out, {recursive: true});
const tan = Math.tan(.88 / 2), side = process.argv.includes('--az0'), lit = process.argv.includes('--lit'), AZ = lit ? -55 : side ? 0 : 140, ELEV = lit ? 0 : side ? 0 : 20, YAW = lit ? 1.48 : undefined;
const root = process.argv.includes('--nobuild') ? resolve(`.tmp/ship-lod/client-${label}`) : await buildClient(`.tmp/ship-lod/client-${label}`);
const staging = await startStagingHost({script: 'tools/validation/render-bench-host.mjs', port, staticRoot: root, controlDir: `.tmp/ship-lod/control-${label}`});
const page = await launchEdge({name: 'ship-lod-' + label, outDir: out, width: 1280, height: 720});
const checks = createChecks(staging.secrets);
const cells = [];
try {
  checks.check('joined', await joinAsPilot(page, staging.url, 'Lod shots', {settleMs: 2500}));
  for (const hull of hulls) {
    await staging.command('one', {hull, dist: 600, el: ELEV, az: AZ, yaw: YAW, y: lit ? 6000 : 0}); await sleep(5000); await staging.command('one', {hull, dist: 600, el: ELEV, az: AZ, yaw: YAW});
    const mine = async () => JSON.parse(await page.js('JSON.stringify(globalThis.b5ShipLod())')).filter((e) => e.key.endsWith(':' + hull));
    let info = []; for (let i = 0; i < 80 && info.length !== 1; i++) { await sleep(500); info = await mine(); }
    const radius = info[0]?.radius; checks.check(hull + ' tracked', radius > 0, JSON.stringify(info.length ? info : JSON.parse(await page.js('JSON.stringify(globalThis.b5ShipLod())')).map((e) => e.key)));
    for (const cover of coverages) {
      const dist = Math.round(radius / (cover * tan));
      await staging.command('one', {hull, dist, el: ELEV, az: AZ, yaw: YAW, y: lit ? 6000 : 0}); await sleep(2500);
      for (const on of cover >= .1 ? ['"mid"', false] : [true, false]) {
        await page.js(`globalThis.b5ShipLod(${on})`); await sleep(1500);
        const level = (await mine())[0]?.level;
        const name = `${label}-${hull}-${String(cover).replace('.', '')}-${on ? 'lod' : 'full'}`;
        await page.shot(name); cells.push({name, text: `${hull} d=${dist}m cov=${cover} ${on ? 'LOD' : 'full'} (${level})`});
      }
      await page.js('globalThis.b5ShipLod(true)');
    }
  }
  checks.check('no page errors', page.errors.length === 0, page.errors.slice(0, 2).join(' | '));
  const html = cells.map((c) => `<figure><div style="background:url(${pathToFileURL(resolve(out, c.name + '.png')).href}) ${lit ? '-560px -277px' : '-550px -274px'}/1280px 720px"></div><figcaption>${c.text}</figcaption></figure>`).join('');
  writeFileSync(resolve(out, label + '-sheet.html'), `<style>body{margin:0;background:#111;color:#ff0;font:13px sans-serif;display:grid;grid-template-columns:repeat(2,640px);grid-auto-rows:${lit ? 365 : 420}px}figure{margin:0}div{width:${lit ? 160 : 200}px;height:${lit ? 90 : 130}px;transform:scale(${lit ? 4 : 3.2});transform-origin:0 0;margin:0}figure{overflow:hidden;width:640px;height:${lit ? 360 : 416}px;position:relative}figcaption{position:absolute;left:4px;bottom:2px;background:#000a}</style>${html}`);
  const sheet = await launchEdge({name: 'sheet-' + label, outDir: out, width: 1300, height: lit ? 2300 : 1700});
  await sheet.goto(pathToFileURL(resolve(out, label + '-sheet.html')).href); await sleep(1500); await sheet.shot(label + '-sheet'); await sheet.close();
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
finally { staging.stop(); }
await checks.finish(page, `${label}-results.json`);
