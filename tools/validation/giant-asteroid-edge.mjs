// Giant asteroid evidence in a real client build: scale next to a ship, a fight using it as cover, its breakup, and a hyperspace view with no rock.
// Usage (Windows Node): node tools/validation/giant-asteroid-edge.mjs <port> [--skip-hyper]
// Writes .tmp/giant-asteroids/*.png and results.json. Start from the worktree root; uses a staging host (giant-asteroid-host.mjs).
import {resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const args = process.argv.slice(2), port = Number(args[0]);
const out = '.tmp/giant-asteroids';
const root = args.includes('--nobuild') ? resolve(out + '/client') : await buildClient(out + '/client');
const staging = await startStagingHost({script: 'tools/validation/giant-asteroid-host.mjs', port, staticRoot: root, controlDir: out + '/control'});
const page = await launchEdge({name: 'giant-asteroids', outDir: out, width: 1280, height: 720});
const checks = createChecks(staging.secrets);
const state = () => page.js('JSON.stringify(globalThis.b5LastState??null)').then((v) => (v ? JSON.parse(v) : null));
try {
  checks.check('joined', await joinAsPilot(page, staging.url, 'Giant check', {settleMs: 2500}));
  // 1. Scale and 2. cover
  console.log('scale', JSON.stringify(await staging.command('scale')));
  await sleep(4000); await page.shot('01-giant-scale');
  if (args.includes('--bench')) {
    const record = (ms) => page.js('globalThis.b5RenderBench(true)').then(() => sleep(ms)).then(() => page.js('JSON.stringify(globalThis.b5RenderBench(false))')).then(JSON.parse);
    const mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
    const sum = (r) => { const s = r.samples, dts = s.slice(1).map((x, i) => x.t - s[i].t); return {frames: s.length, frameMean: +mean(dts).toFixed(1), draws: Math.round(mean(s.map((x) => x.draws))), active: Math.round(mean(s.map((x) => x.active))), indices: Math.round(mean(s.map((x) => x.indices)))}; };
    const facing = sum(await record(8000));
    await staging.command('away'); await sleep(3000);
    const behind = sum(await record(8000));
    console.log('BENCH giant in view', JSON.stringify(facing)); console.log('BENCH giant behind', JSON.stringify(behind));
    await staging.command('scale'); await sleep(2000);
  }
  console.log('cover', JSON.stringify(await staging.command('cover')));
  await sleep(2500);
  // K charges the coilgun and fires on release; shoot three rounds so the impact is on screen.
  for (let round = 0; round < 3; round++) {
    await page.keyDown('KeyK'); await sleep(2200); await page.keyUp('KeyK'); await sleep(round === 2 ? 450 : 1500);
    if (round >= 1) await page.shot('02-cover-shot-hits-rock-' + round);
  }
  const hit = await staging.command('state');
  console.log('after fire', JSON.stringify(hit.outcome.result));
  checks.check('the pilot hit the giant (integrity dropped)', hit.outcome.result.integrity !== null && hit.outcome.result.integrity < hit.outcome.result.max);
  // 3. Breakup
  await staging.command('scale'); await sleep(2500);
  console.log('shatter', JSON.stringify(await staging.command('shatter')));
  await sleep(700); await page.shot('03-breakup-a');
  await sleep(2500); await page.shot('03-breakup-b');
  await sleep(6000); await page.shot('03-breakup-c-small-rocks');
  const after = await staging.command('state');
  console.log('after break', JSON.stringify(after.outcome.result));
  checks.check('broken giant leaves 5 small rocks', after.outcome.result.rocks.filter((r) => r.includes('-frag-')).length === 5);
  // 4. Hyperspace
  if (!args.includes('--skip-hyper')) {
    await page.js(`document.querySelector('#openAtlas').click()`); await sleep(800);
    const options = await page.js(`[...document.querySelector('#atlasSystems').options].map(o=>o.value)`);
    let chosen = null;
    for (const value of options) {
      await page.js(`(()=>{const s=document.querySelector('#atlasSystems');s.value=${JSON.stringify(value)};s.dispatchEvent(new Event('change'));})()`);
      const course = await page.js(`document.querySelector('#atlasCourse').textContent`);
      if ((course || '').split('→').length >= 2) { chosen = {value, course}; break; }
    }
    console.log('course', JSON.stringify(chosen));
    await sleep(600); await page.js(`document.querySelector('#atlas').close()`); await sleep(400);
    // The pilot is far from the gate after the scale staging: put it back near the station so the autopilot reaches the gate.
    let inHyper = false, meshCount = null;
    for (let t = 0; t < 400 && !inHyper; t++) {
      const st = await state(); if (st?.hyper?.state === 'lane') { inHyper = true; break; }
      await sleep(1000);
    }
    checks.check('entered hyperspace', inHyper);
    if (inHyper) {
      await sleep(6000); await page.shot('04-hyperspace-no-asteroids');
      const st = await state();
      checks.check('hyperspace snapshot carries the hyper view', !!st.hyper);
    }
  }
} catch (error) {
  checks.check('script completed', false, String(error?.stack ?? error));
} finally {
  await staging.stop();
  await checks.finish(page, 'results.json');
}
