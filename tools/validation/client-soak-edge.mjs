// Client soak: a headless pilot loops undock -> raid arena (primary, secondary, real Anvil missiles, kills, wrecks) -> dock -> port-service tour,
// Outfitter, Bonded Storage and Journal -> undock, for N minutes on a staging host, and samples retained memory every ~30 s:
// heap after a forced GC, DOM nodes, listeners, layout count, Babylon scene object and observer counts, local pool sizes, active timers,
// ResizeObserver errors and frame time (median / p95 over a 5 s window). Writes samples.json, samples.csv, slopes.json, chart.png and a progress log.
// Usage: node tools/validation/client-soak-edge.mjs --minutes 20 --port 3710 --out .tmp/soak-before [--hop] [--sample 30]
//        node tools/validation/client-soak-edge.mjs --chart <before samples.json> [<after samples.json>] --out <dir>     (chart only)
// Port from your assigned range. Keep everything under .tmp; nothing here is committed with an invite.
import {appendFileSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {launchEdge, sleep} from './lib/edge.mjs';
import {BOT_HOOK, botInput, botOn, gameState} from './lib/bot.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const argv = process.argv.slice(2);
const opt = (name, fallback) => { const i = argv.indexOf('--' + name); return i < 0 ? fallback : (argv[i + 1]?.startsWith('--') || argv[i + 1] === undefined ? true : argv[i + 1]); };
const outDir = resolve(String(opt('out', '.tmp/soak')));
mkdirSync(outDir, {recursive: true});
const logFile = join(outDir, 'progress.log');
const log = (...a) => { const line = new Date().toISOString().slice(11, 19) + ' ' + a.join(' '); console.log(line); appendFileSync(logFile, line + '\n'); };

// ---------- analysis and chart ----------
const flatten = (row) => {
  const out = {t: row.t, phase: row.phase, heapMB: row.heapMB, nodes: row.metrics.Nodes, listeners: row.metrics.JSEventListeners, layoutCount: row.metrics.LayoutCount,
    documents: row.metrics.Documents, domAll: row.dom, frameMed: row.frame.med, frameP95: row.frame.p95, intervals: row.intervals, listenersNet: row.listenersNet,
    roErr: row.roErr, roLive: row.roCreated, perfEntries: row.perfEntries, globals: row.globals};
  for (const [k, v] of Object.entries(row.scene ?? {})) if (typeof v === 'number') out['scene_' + k] = v;
  out.observersTotal = Object.entries(row.scene ?? {}).filter(([k]) => /^e?obs_/.test(k)).reduce((a, [, v]) => a + v, 0);
  for (const [k, v] of Object.entries(row.feel ?? {})) if (typeof v === 'number') out['feel_' + k] = v;
  for (const [k, v] of Object.entries(row.audio ?? {})) if (typeof v === 'number') out['audio_' + k] = v;
  for (const [k, v] of Object.entries(row.topDom ?? {})) out['dom_' + k] = v;
  return out;
};
function slopes(rows, warmupSec = 120) {
  const flat = rows.map(flatten), use = flat.filter((r) => r.t >= warmupSec);
  const pts = use.length >= 4 ? use : flat, out = {};
  for (const key of new Set(pts.flatMap((r) => Object.keys(r)))) {
    const ys = pts.map((r) => r[key]); if (!ys.every((v) => typeof v === 'number')) continue;
    const xs = pts.map((r) => r.t / 60), n = xs.length, mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n;
    const den = xs.reduce((a, x) => a + (x - mx) ** 2, 0) || 1, slope = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / den;
    out[key] = {perMin: +slope.toFixed(3), first: ys[0], last: ys[n - 1], min: Math.min(...ys), max: Math.max(...ys)};
  }
  return out;
}
const PANELS = [['heapMB', 'JS heap after GC (MB)'], ['domAll', 'DOM elements'], ['listeners', 'event listeners (CDP)'], ['scene_meshes', 'Babylon meshes'], ['scene_materials', 'materials'],
  ['scene_textures', 'textures'], ['scene_particleSystems', 'particle systems'], ['observersTotal', 'observers (scene + engine)'], ['scene_transformNodes', 'transform nodes'],
  ['scene_geometries', 'geometries'], ['intervals', 'live setInterval timers'], ['frameP95', 'frame time p95 (ms)']];
function chartSvg(sets) {
  const W = 1500, cols = 4, pw = 340, ph = 200, gx = 30, gy = 56, rowsN = Math.ceil(PANELS.length / cols), H = rowsN * (ph + gy) + 70;
  const palette = ['#8a8f98', '#0f8a5f', '#c2570c'];
  const flat = sets.map((s) => ({label: s.label, rows: s.rows.map(flatten), slope: slopes(s.rows)}));
  const parts = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="Segoe UI, Arial, sans-serif"><rect width="100%" height="100%" fill="#fff"/>`,
    `<text x="20" y="28" font-size="20" font-weight="600" fill="#111">Client soak: ${flat.map((s, i) => `<tspan fill="${palette[i]}">${s.label}</tspan>`).join(' vs ')}</text>`];
  PANELS.forEach(([key, title], idx) => {
    const x0 = 20 + (idx % cols) * (pw + gx) + 40, y0 = 70 + Math.floor(idx / cols) * (ph + gy), w = pw - 50;
    const all = flat.flatMap((s) => s.rows.map((r) => r[key]).filter((v) => typeof v === 'number'));
    if (!all.length) return;
    const tMax = Math.max(...flat.flatMap((s) => s.rows.map((r) => r.t))), lo = Math.min(...all), hi = Math.max(...all), pad = (hi - lo) * .1 || Math.max(1, hi * .1);
    const yv = (v) => y0 + ph - ((v - (lo - pad)) / (hi - lo + 2 * pad)) * ph, xv = (t) => x0 + (t / (tMax || 1)) * w;
    parts.push(`<text x="${x0 - 36}" y="${y0 - 10}" font-size="13" font-weight="600" fill="#222">${title}</text>`,
      `<rect x="${x0}" y="${y0}" width="${w}" height="${ph}" fill="#fafafa" stroke="#ccd"/>`,
      `<text x="${x0 - 4}" y="${y0 + 10}" font-size="10" text-anchor="end" fill="#555">${(hi + pad).toFixed(hi > 100 ? 0 : 1)}</text><text x="${x0 - 4}" y="${y0 + ph}" font-size="10" text-anchor="end" fill="#555">${(lo - pad).toFixed(hi > 100 ? 0 : 1)}</text>`,
      `<text x="${x0 + w}" y="${y0 + ph + 13}" font-size="10" text-anchor="end" fill="#555">${Math.round(tMax / 60)} min</text>`);
    flat.forEach((s, i) => {
      const pts = s.rows.filter((r) => typeof r[key] === 'number').map((r) => `${xv(r.t).toFixed(1)},${yv(r[key]).toFixed(1)}`).join(' ');
      parts.push(`<polyline fill="none" stroke="${palette[i]}" stroke-width="2" points="${pts}"/>`);
      const sl = s.slope[key]; if (sl) parts.push(`<text x="${x0 + 6}" y="${y0 + ph - 8 - i * 13}" font-size="11" fill="${palette[i]}">${s.label}: ${sl.perMin >= 0 ? '+' : ''}${sl.perMin}/min</text>`);
    });
  });
  return parts.join('') + '</svg>';
}
async function renderChart(sets, file) {
  const svg = chartSvg(sets), m = /width="(\d+)" height="(\d+)"/.exec(svg);
  writeFileSync(file.replace(/\.png$/, '.svg'), svg);
  const page = await launchEdge({name: 'soak-chart', outDir, width: +m[1], height: +m[2]});
  try { await page.goto('data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64')); await sleep(800); await page.shot(file); } finally { await page.close(); }
}
const load = (f, label) => ({label, rows: JSON.parse(readFileSync(resolve(f), 'utf8'))});

if (opt('chart', false)) {
  const files = argv.slice(argv.indexOf('--chart') + 1).filter((a, i, l) => !a.startsWith('--') && !(l[i - 1] === '--out'));
  await renderChart(files.map((f, i) => load(f, i === 0 && files.length > 1 ? 'before' : files.length > 1 ? 'after' : 'soak')), join(outDir, 'chart.png'));
  process.exit(0);
}

// ---------- the soak ----------
const minutes = Number(opt('minutes', 20)), port = Number(opt('port', 0)), sampleSec = Number(opt('sample', 30)), hop = !!opt('hop', false);
if (!port) throw new Error('Pass --port from your assigned range.');
const SOAK_HOOK = `(()=>{const S=window.__soak={roErr:0,add:0,rem:0,roCreated:0,intervals:new Set()};
const add=EventTarget.prototype.addEventListener,rem=EventTarget.prototype.removeEventListener;
S.who={};EventTarget.prototype.addEventListener=function(...a){S.add++;if(S.add%25===0){const k=(this.id?'#'+this.id:this.tagName||this.constructor?.name||'?')+' '+a[0]+' '+new Error().stack.split('\\n').slice(2,5).map(l=>l.split('assets/').pop().trim()).join('|');S.who[k]=(S.who[k]||0)+1;}return add.apply(this,a);};EventTarget.prototype.removeEventListener=function(...a){S.rem++;return rem.apply(this,a);};
const si=window.setInterval,ci=window.clearInterval;window.setInterval=function(...a){const id=si.apply(this,a);S.intervals.add(id);return id;};window.clearInterval=function(id){S.intervals.delete(id);return ci.call(this,id);};
const RO=window.ResizeObserver;if(RO)window.ResizeObserver=class extends RO{constructor(cb){super(cb);S.roCreated++;}};
window.addEventListener('error',e=>{if(/ResizeObserver/.test(e.message||''))S.roErr++;},true);
window.__ft=[];let last=performance.now();(function f(t){window.__ft.push([t,t-last]);last=t;if(window.__ft.length>1500)window.__ft.splice(0,700);requestAnimationFrame(f);})(last);})()`;
const PROBE = `(()=>{const S=window.__soak||{},now=performance.now(),ft=(window.__ft||[]).filter(e=>e[0]>now-5000).map(e=>e[1]).sort((a,b)=>a-b);
const q=p=>ft.length?ft[Math.min(ft.length-1,Math.floor(ft.length*p))]:null;
const tops={};for(const e of document.querySelectorAll('[id]')){const n=e.getElementsByTagName('*').length;if(n>=40)tops[e.id]=n;}
const topDom=Object.fromEntries(Object.entries(tops).sort((a,b)=>b[1]-a[1]).slice(0,6));
let feel={},audio={};try{const f=globalThis.b5WeaponFeel?.();feel=f?.scene||{};audio=f?.audio||{};}catch{}
return {dom:document.getElementsByTagName('*').length,frame:{med:q(.5),p95:q(.95),n:ft.length},scene:globalThis.b5SoakStats?.()||{},feel:Object.fromEntries(Object.entries(feel).filter(([,v])=>typeof v==='number')),
audio:Object.fromEntries(Object.entries(audio).filter(([,v])=>typeof v==='number')),topDom,intervals:S.intervals?S.intervals.size:-1,listenersNet:(S.add||0)-(S.rem||0),roErr:S.roErr||0,roCreated:S.roCreated||0,
who:Object.entries(S.who||{}).sort((a,b)=>b[1]-a[1]).slice(0,4),perfEntries:performance.getEntries().length,globals:Object.keys(globalThis).length};})()`;

const rows = []; let page, staging, phase = 'start', stopping = false; const t0 = Date.now();
async function sample() {
  const probe = await page.js(PROBE);
  await page.send('HeapProfiler.collectGarbage'); await page.send('HeapProfiler.collectGarbage');
  const m = Object.fromEntries(((await page.send('Performance.getMetrics')).result?.metrics ?? []).map((x) => [x.name, x.value]));
  const row = {t: Math.round((Date.now() - t0) / 1000), phase, heapMB: +(m.JSHeapUsedSize / 1048576).toFixed(1), metrics: {Nodes: m.Nodes, JSEventListeners: m.JSEventListeners, LayoutCount: m.LayoutCount, Documents: m.Documents}, ...probe};
  rows.push(row); writeFileSync(join(outDir, 'samples.json'), JSON.stringify(rows));
  const f = flatten(row);
  if (row.who?.length) log('  adders ' + JSON.stringify(row.who).slice(0, 900));
  log(`sample t=${row.t}s phase=${phase} heap=${row.heapMB}MB dom=${f.domAll} listeners=${f.listeners} meshes=${f.scene_meshes} mats=${f.scene_materials} tex=${f.scene_textures} ps=${f.scene_particleSystems} obs=${f.observersTotal} intervals=${f.intervals} frame=${f.frameMed?.toFixed?.(1)}/${f.frameP95?.toFixed?.(1)}ms roErr=${f.roErr}`);
}
const writeCsv = () => {
  const flat = rows.map(flatten), keys = [...new Set(flat.flatMap(Object.keys))];
  writeFileSync(join(outDir, 'samples.csv'), [keys.join(','), ...flat.map((r) => keys.map((k) => r[k] ?? '').join(','))].join('\n'));
};
const me = async () => (await gameState(page))?.pilots.find((p) => p.account);
async function untilState(test, ms) { for (let t = Date.now(); Date.now() - t < ms; await sleep(300)) { const p = await me(); if (p && test(p)) return true; } return false; }
const click = (sel) => page.click(sel);
async function portTour() {
  const services = await page.js(`[...document.querySelectorAll('#portServices button')].map(b=>b.dataset.service)`);
  for (const key of services ?? []) {
    await page.js(`document.querySelector('#portServices [data-service="${key}"]')?.click()`); await sleep(700);
    await page.js(`document.querySelectorAll('#serviceDesk *').forEach(e=>{if(e.scrollHeight>e.clientHeight+20&&getComputedStyle(e).overflowY!=='visible'){e.scrollTop=e.scrollHeight;}})`);
    await sleep(300);
    await page.js(`document.querySelectorAll('#serviceDesk *').forEach(e=>{if(e.scrollTop>0)e.scrollTop=0;})`);
    if (process.env.SOAK_TRACE) log('     service', key, 'listenersNet', await page.js('(window.__soak.add-window.__soak.rem)'));
  }
}
async function outfitterVisit() {
  if (!await page.js(`!!document.querySelector('#portServices [data-service="outfitter"]:not(:disabled)')`)) return;
  await page.js(`document.querySelector('#portServices [data-service="outfitter"]').click()`);
  if (!await page.waitForSelector('.outfitter-source-tabs', 8000)) return;
  await sleep(1200);
  await page.js(`(()=>{const s=document.querySelector('.ship-slot[data-mount-slot]');s?.click();})()`);
  for (const tab of ['Dealer', 'Ship locker', 'Bonded Storage', 'Dealer']) {
    await page.js(`[...document.querySelectorAll('.outfitter-source-tabs [role=tab]')].find(x=>x.textContent.trim().startsWith('${tab}'))?.click()`); await sleep(700);
    for (const frac of [1, .5, 0]) { await page.js(`(()=>{const g=[...document.querySelectorAll('.eq-grid')].find(g=>g.offsetParent);if(g)g.scrollTop=(g.scrollHeight-g.clientHeight)*${frac};})()`); await sleep(250); }
  }
  await page.js(`document.querySelector('#portServices [data-service="hangar"]')?.click()`); await sleep(500);
}
async function overlays() {
  await page.js(`document.querySelector('#portServices [data-service="shipyard"]')?.click()`); await sleep(600);
  if (await page.clickText('Bonded Storage')) { await sleep(1500); await page.tap('Escape'); await sleep(600); }
  for (const id of ['openStory', 'openPilotInfo', 'openAtlas']) {
    if (await page.js(`(()=>{const b=document.getElementById('${id}');if(!b||b.hidden||b.disabled)return false;b.click();return true;})()`)) { await sleep(1200); await page.tap('Escape'); await sleep(600); }
  }
}
async function flight(cycle) {
  phase = 'arena'; log('cycle', cycle, 'arena');
  await staging.command('arena', {n: 4, system: hop && cycle % 4 === 3 ? 'riftwatch' : 'epsilon'}); await sleep(1500);
  await botOn(page, true);
  const fly0 = Date.now(); let seq = 1e8 + cycle * 1e5, missiles = 0;
  while (Date.now() - fly0 < 28000 && !stopping) {
    const s = (Date.now() - fly0) / 1000;
    await botInput(page, {seq: ++seq, thrust: s % 9 < 6 ? 1 : 0, brake: s % 9 >= 7, turn: Math.sin(s * .7) * .8, look: Math.cos(s * .5) * .4, fire: s % 4 < 3, kinetic: s % 5 < 2.5, strafe: Math.sin(s) * .5});
    if (missiles < 3 && s > 3 + missiles * 8) { missiles++; await staging.command('missile'); }
    await sleep(60);
  }
  await botInput(page, {seq: ++seq, brake: true}); phase = 'settle'; await sleep(6000);
}
async function portVisit(cycle) {
  phase = 'port'; log('cycle', cycle, 'port');
  await staging.command('dock');
  if (!await untilState((p) => p.docked, 15000)) { log('not docked'); return; }
  await page.waitForSelector('#portServices button', 20000, {visible: true}); await sleep(1200);
  const mark = async (label) => log('   step', label, 'listenersNet', await page.js('(window.__soak.add-window.__soak.rem)'), 'dom', await page.js('document.getElementsByTagName("*").length'));
  await mark('docked');
  if (process.env.SOAK_TRACE) { const p = await me(); log('     account', JSON.stringify(Object.entries(p?.account ?? {}).map(([k, v]) => [k, JSON.stringify(v)?.length ?? 0]).sort((a, b) => b[1] - a[1]).slice(0, 6)), 'items', p?.account?.items?.length, 'bonded', p?.account?.bondedStorage?.items?.length, 'summary', JSON.stringify(p?.account?.bondedSummary)); }
  if (process.env.SOAK_TRACE) log('     state churn while docked', JSON.stringify(await page.js(`new Promise(r=>{const prev={},changes={};let n=0,last=null;const iv=setInterval(()=>{const st=globalThis.b5LastState;if(!st||st===last)return;last=st;n++;
    const check=(p,o)=>{for(const [k,v] of Object.entries(o||{})){const s=JSON.stringify(v),key=p+k;if(prev[key]!==undefined&&prev[key]!==s)changes[key]=(changes[key]||0)+1;prev[key]=s;}};
    const me=st.pilots.find(p=>p.account);check('',st);check('pilot.',me);check('acct.',me?.account);},10);
    setTimeout(()=>{clearInterval(iv);r({states:n,changes:Object.entries(changes).sort((a,b)=>b[1]-a[1]).slice(0,10)});},4000);})`)));
  for (let pass = 0; pass < 2; pass++) { await portTour(); await mark('tour'); await outfitterVisit(); await mark('outfitter'); await overlays(); await mark('overlays'); }
  phase = 'undock';
  await click('#undock'); await untilState((p) => !p.docked, 20000); await sleep(1500);
}
try {
  log('building client'); const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/client-soak-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  page = await launchEdge({name: 'soak', outDir, width: 1280, height: 720, hooks: [BOT_HOOK, SOAK_HOOK], extraArgs: ['--enable-precise-memory-info', '--js-flags=--expose-gc']});
  await page.send('Performance.enable');
  if (!await joinAsPilot(page, staging.url, 'Soak pilot')) throw new Error('did not reach flight');
  log('joined; soaking', minutes, 'min, sample every', sampleSec, 's, hop', hop);
  const t1 = Date.now(); let lastSample = 0;
  const sampler = setInterval(() => { if (Date.now() - lastSample > sampleSec * 900) { lastSample = Date.now(); sample().catch((e) => log('sample error', e.message)); } }, 1000);
  await sample(); lastSample = Date.now();
  for (let cycle = 0; Date.now() - t1 < minutes * 60000; cycle++) {
    try { await portVisit(cycle); await flight(cycle); } catch (e) { log('cycle error', String(e?.stack ?? e).split('\n').slice(0, 3).join(' | ')); await sleep(2000); }
  }
  stopping = true; clearInterval(sampler); await sleep(1500); phase = 'end'; await sample(); writeCsv();
  const sl = slopes(rows); writeFileSync(join(outDir, 'slopes.json'), JSON.stringify(sl, null, 1));
  const keys = ['heapMB', 'domAll', 'listeners', 'scene_meshes', 'scene_materials', 'scene_textures', 'scene_particleSystems', 'observersTotal', 'intervals', 'frameP95', 'roErr'];
  log('SLOPES per min (after 2 min warmup): ' + keys.map((k) => `${k} ${sl[k]?.perMin} (${sl[k]?.first}->${sl[k]?.last})`).join('; '));
  const grow = Object.entries(sl).filter(([k, v]) => v.perMin > 0.05 * Math.max(1, Math.abs(v.first)) / 10 && v.last > v.first && !/^t$|LayoutCount|roLive/.test(k)).map(([k, v]) => `${k} +${v.perMin}/min`);
  log('GROWING: ' + grow.join('; '));
  log('page errors: ' + page.errors.length + ' ' + page.errors.slice(0, 4).join(' | ').slice(0, 600));
  await renderChart([load(join(outDir, 'samples.json'), String(opt('label', 'soak')))], join(outDir, 'chart.png'));
  log('done');
} catch (error) { log('FATAL', String(error?.stack ?? error)); writeCsv(); process.exitCode = 1; }
finally { staging?.stop(); await page?.close(); }
