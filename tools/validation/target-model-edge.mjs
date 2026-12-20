// Target card model: a staged ship nose-on, broadside and turning away, and the crew tier badges, wide and narrow, in a real client build.
// Usage (Windows Node): node tools/validation/target-model-edge.mjs <port> [--nobuild]    -> .tmp/target-model/*.png (uses ward-card-host.mjs)
import {resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const port = Number(process.argv[2]), out = '.tmp/target-model';
const root = process.argv.includes('--nobuild') ? resolve(out + '/client') : await buildClient(out + '/client');
const staging = await startStagingHost({script: 'tools/validation/ward-card-host.mjs', port, staticRoot: root, controlDir: out + '/control'});
const page = await launchEdge({name: 'target-model', outDir: out, width: 1280, height: 720});
const checks = createChecks(staging.secrets);
const poses = {
  nose: {yaw: Math.PI}, broadside: {yaw: Math.PI / 2}, away: {yaw: 0.35, pitch: 0.15, roll: 0.3},
  green: {yaw: Math.PI * 0.8, captainTier: 'green'}, elite: {yaw: Math.PI * 0.8, captainTier: 'elite'}, champion: {yaw: Math.PI * 0.8, captainTier: 'champion'},
};
const badge = () => page.js(`(()=>{const b=document.querySelector('#targetTier');return {hidden:b?.hidden,text:b?.innerText,registry:document.querySelector('#targetRegistry')?.innerText};})()`);
try {
  checks.check('joined', await joinAsPilot(page, staging.url, 'Target model', {settleMs: 2500}));
  for (const [width, height, tag] of [[1280, 720, 'wide'], [1920, 1080, 'full'], [390, 800, 'narrow']]) {
    await page.setViewport(width, height, width < 500); await sleep(800);
    for (const [name, pose] of Object.entries(poses)) {
      await staging.command('ship', pose); await sleep(1500);
      await page.tap('KeyY'); await sleep(1500);
      const b = await badge(); console.log(tag, name, JSON.stringify(b));
      if (name === 'green' || name === 'elite' || name === 'champion') checks.check(`${tag} ${name} badge`, !b.hidden && b.text.toLowerCase() === (name), JSON.stringify(b));
      else checks.check(`${tag} ${name} no badge`, b.hidden === true, JSON.stringify(b));
      checks.check(`${tag} ${name} tier not repeated`, !/crew|captain/i.test(b.registry ?? ''), JSON.stringify(b));
      await page.shot(`${tag}-${name}`);
    }
  }
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
finally { staging.stop(); }
await checks.finish(page, 'results.json');
