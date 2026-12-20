// Render benchmark in a real client build: a staged heavy fight (render-bench-host.mjs), pilot firing, frame stats over a fixed window.
// Usage (Windows Node): node tools/validation/render-bench-edge.mjs <label> <port> [--runs 3] [--seconds 20] [--shots] [--keep-build]
// Writes .tmp/render-bench/<label>.json (and <label>-*.png with --shots). Headless Edge uses software GL: only compare runs from the same machine/harness.
import {mkdirSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const args = process.argv.slice(2);
const [label, portText] = args;
const opt = (name, fallback) => { const i = args.indexOf('--' + name); return i < 0 ? fallback : Number(args[i + 1]); };
const runs = opt('runs', 3), seconds = opt('seconds', 20), port = Number(portText);
const out = '.tmp/render-bench'; mkdirSync(out, {recursive: true});
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);

function summarize(res) {
  const s = res.samples, dts = s.slice(1).map((x, i) => x.t - s[i].t);
  return {frames: s.length, fps: +(1000 / mean(dts)).toFixed(2), frameMean: +mean(dts).toFixed(2), frameP95: +pct(dts, .95).toFixed(2), frameMax: +Math.max(...dts).toFixed(1),
    loopMean: +mean(s.map((x) => x.loop)).toFixed(2), renderMean: +mean(s.map((x) => x.render)).toFixed(2), evalMean: +mean(s.map((x) => x.eval)).toFixed(2),
    draws: Math.round(mean(s.map((x) => x.draws))), activeMeshes: Math.round(mean(s.map((x) => x.active))), totalMeshes: s[s.length - 1].meshes,
    activeIndices: Math.round(mean(s.map((x) => x.indices))), glowOccluders: res.glow, glowTracked: res.tracked, totalVertices: res.totalVertices, materials: res.materials};
}

const root = args.includes('--nobuild') ? resolve(`.tmp/render-bench/client-${label}`) : await buildClient(`.tmp/render-bench/client-${label}`);
const staging = await startStagingHost({script: 'tools/validation/render-bench-host.mjs', port, staticRoot: root, controlDir: `.tmp/render-bench/control-${label}`});
const page = await launchEdge({name: 'render-bench-' + label, outDir: out, width: 1280, height: 720});
const checks = createChecks(staging.secrets);
const record = (ms) => page.js('globalThis.b5RenderBench(true)').then(() => sleep(ms)).then(() => page.js('JSON.stringify(globalThis.b5RenderBench(false))')).then(JSON.parse);
const results = {label, runs: [], hitch: [], byHull: null};
try {
  checks.check('joined', await joinAsPilot(page, staging.url, 'Render bench', {settleMs: 2500}));
  if (args.includes('--shots')) {
    const setups = {veryclose: {n: 6, scale: .06, spread: .3}, close: {n: 9, scale: .22, spread: .5}, dogfight: {n: 9, scale: .8, spread: .7}, far: {min: 6000, scale: .9, spread: .5}};
    for (const [name, cmd] of Object.entries(setups)) {
      await staging.command('fight', cmd); await sleep(5000);
      await page.keyDown('KeyK'); await sleep(900);
      for (const on of [true, false]) { await page.js(`globalThis.b5ShipLod(${on})`); await sleep(1200); await page.shot(`${label}-${name}-${on ? 'lod' : 'full'}`); }
      await page.js('globalThis.b5ShipLod(true)'); await page.keyUp('KeyK');
    }
  } else {
    for (let r = 0; r < runs; r++) {
      console.log('fight', JSON.stringify(await staging.command('fight', opt('n') ? {n: opt('n')} : {}))); await sleep(6000);
      console.log('count', JSON.stringify(await staging.command('count', {}, 5000).catch((e) => e.message)));
      if (args.includes('--target')) { await page.tap('KeyT'); await sleep(500); } // lock the closest hostile so the target card model renders
      await page.keyDown('KeyK');
      const steady = await record(seconds * 1000);
      results.runs.push(summarize(steady)); results.byHull ??= steady.byHull; results.split = steady.split; results.lod = steady.lod;
      // spawn hitch: six fighters appear one second into a four second recording
      await page.js('globalThis.b5RenderBench(true)');
      await sleep(1000); await staging.command('wing');
      await sleep(3500);
      const hitch = JSON.parse(await page.js('JSON.stringify(globalThis.b5RenderBench(false))'));
      const s = hitch.samples, dts = s.slice(1).map((x, i) => ({dt: x.t - s[i].t, at: x.t - s[0].t}));
      results.hitch.push(+Math.max(...dts.filter((d) => d.at > 900).map((d) => d.dt)).toFixed(1));
      await page.keyUp('KeyK');
    }
    const keys = Object.keys(results.runs[0]);
    results.median = Object.fromEntries(keys.map((k) => [k, +median(results.runs.map((x) => x[k])).toFixed(2)]));
    results.hitchMedian = median(results.hitch);
    console.log(JSON.stringify({label, median: results.median, hitch: results.hitch}, null, 1));
    writeFileSync(`${out}/${label}.json`, JSON.stringify(results, null, 1));
    checks.check('frames recorded', results.runs.every((x) => x.frames > 20));
  }
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
finally { staging.stop(); }
await checks.finish(page, `${label}-results.json`);
