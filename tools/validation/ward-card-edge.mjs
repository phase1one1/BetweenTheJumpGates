// Target card and label of an escort ward in each state, wide and narrow, in a real client build.
// Usage (Windows Node): node tools/validation/ward-card-edge.mjs <port> [--nobuild]    -> .tmp/ward-card/*.png
import {resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const port = Number(process.argv[2]), out = '.tmp/ward-card';
const root = process.argv.includes('--nobuild') ? resolve(out + '/client') : await buildClient(out + '/client');
const staging = await startStagingHost({script: 'tools/validation/ward-card-host.mjs', port, staticRoot: root, controlDir: out + '/control'});
const page = await launchEdge({name: 'ward-card', outDir: out, width: 1280, height: 720});
const checks = createChecks(staging.secrets);
const expect = {waiting: 'Waiting for an escort', near: 'Under way, escort near', alone: 'Under way alone, half speed', holding: 'Holding: no escort in system', arrived: 'Arrived', gate: 'At the gate'};
try {
  checks.check('joined', await joinAsPilot(page, staging.url, 'Ward card', {settleMs: 2500}));
  for (const [width, height, tag] of [[1280, 720, 'wide'], [390, 800, 'narrow']]) {
    await page.setViewport(width, height, width < 500); await sleep(800);
    for (const state of Object.keys(expect)) {
      await staging.command('ward', {state}); await sleep(1500);
      await page.tap('KeyY'); await sleep(1200);
      const card = await page.js(`(()=>{const c=document.querySelector('#targetCard');return {hidden:c?.hidden,text:c?.innerText,label:document.querySelector('#contactCue')?.innerText};})()`);
      console.log(tag, state, JSON.stringify(card));
      checks.check(`${tag} ${state}`, !!card?.text?.includes(expect[state]), JSON.stringify(card));
      if (state === 'waiting' || state === 'alone' || state === 'arrived') await page.shot(`${tag}-${state}`);
    }
  }
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
finally { staging.stop(); }
await checks.finish(page, 'results.json');
