// Window decks and running lights (apps/client/hull-lights.js) in a real build on the real graphics card.
// Usage: node tools/validation/hull-lights-edge.mjs <port> <label> [outDir] [clientDir]
// clientDir reuses a built client (for a before/after pair, build the old tree's client once and pass it here).
import {writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const port = Number(process.argv[2]), label = process.argv[3] ?? 'run';
if (!port) throw new Error('Pass a port from your assigned range.');
const out = resolve(process.argv[4] ?? '.tmp/hull-lights', label);
const HIDE = "(()=>{for(const e of document.body.querySelectorAll('*'))if(e.tagName!=='CANVAS'&&!e.querySelector('canvas'))e.style.visibility='hidden';return 1})()";
const SHOW = "(()=>{for(const e of document.body.querySelectorAll('*'))e.style.visibility='';return 1})()";
const quality = (value) => `(()=>{const s=document.querySelector('#vfxQuality');s.value='${value}';s.dispatchEvent(new Event('change',{bubbles:true}));return s.value})()`;
const root = process.argv[5] ? resolve(process.argv[5]) : await buildClient(join(out, 'client'));
const staging = await startStagingHost({script: 'tools/validation/hull-lights-host.mjs', port, staticRoot: root, controlDir: join(out, 'control')});
const checks = createChecks(staging.secrets), c = checks.check;
let page;
try {
  page = await launchEdge({name: 'hull-lights-' + label, outDir: out, width: 1280, height: 720, reducedMotion: false, extraArgs: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--force_high_performance_gpu']});
  c('joined', await joinAsPilot(page, staging.url, 'Light check', {focus: true}));
  const renderer = await page.js(`(()=>{const g=document.createElement('canvas').getContext('webgl2'),e=g.getExtension('WEBGL_debug_renderer_info');return g.getParameter(e.UNMASKED_RENDERER_WEBGL)})()`);
  c('real graphics card', /NVIDIA/.test(renderer), renderer);
  const view = async (name, command, extra, {hud = false, wait = 2500} = {}) => {
    await staging.command(command, extra); await page.js(hud ? SHOW : HIDE); await sleep(wait); await page.shot(name);
  };
  for (const [hull, lit, close] of [['hyperion', 400, 170], ['gquan', 400, 200], ['bulk-freighter', 400, 160]]) {
    await view(hull + '-dark600', 'one', {hull, dist: 600, back: true, fighter: [-110, 35, 560]}, {hud: true});
    await view(hull + '-lit400', 'one', {hull, dist: lit, fighter: [80, 30, lit - 30]});
    await view(hull + '-close', 'one', {hull, dist: close, back: true, fighter: [-35, 12, close - 30]});
  }
  // Blink filmstrip: eight frames a quarter of a second apart, then one sheet.
  await staging.command('one', {hull: 'hyperion', dist: 500, back: true}); await page.js(HIDE); await sleep(2500);
  const frames = [];
  for (let i = 0; i < 8; i++) { const name = 'blink-' + i; await page.shot(name); frames.push(name); await sleep(230); }
  await view('gate', 'gate', {hull: 'hyperion'}, {wait: 3500});
  await view('quality-high', 'one', {hull: 'hyperion', dist: 350, back: true});
  await page.js(quality('low')); await sleep(2000); await page.shot('quality-low');
  await page.js(quality('high')); await sleep(2000); await page.shot('quality-high-again');
  await staging.command('hyper'); await page.js(SHOW); await sleep(14000); await page.shot('hyperspace');
  c('no page errors', page.errors.length === 0, page.errors.slice(0, 2).join(' | '));
  const cells = frames.map((f) => `<div><img src="${pathToFileURL(join(out, f + '.png')).href}"></div>`).join('');
  writeFileSync(join(out, 'blink.html'), `<style>body{margin:0;background:#400;display:grid;grid-template-columns:repeat(2,640px);gap:1px;overflow:hidden}div{width:640px;height:179px;overflow:hidden;position:relative}img{position:absolute;left:-320px;top:-240px}</style>${cells}`);
  await page.goto(pathToFileURL(join(out, 'blink.html')).href); await sleep(1500); await page.shot('blink-filmstrip');
} catch (error) { c('script completed', false, String(error?.stack ?? error)); }
finally { try { await page?.close(); } finally { staging.stop(); } }
await checks.finish(page, label + '-results.json');
