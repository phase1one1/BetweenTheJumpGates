// Outfitter leak check: a White Star pilot with a crowded locker and Bonded Storage, docked at Epsilon in Test mode.
// On each tab (Dealer, Ship locker, Bonded Storage) with a slot filter: heap, DOM and img counts, node replacement rate, scrollTop over a sample window.
// Usage: node tools/validation/outfitter-leak-edge.mjs <basePort> [outDir] [seconds]
import {join, resolve} from 'node:path';
import {writeFileSync} from 'node:fs';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a base port from 3800-3899.');
const outDir = resolve(process.argv[3] ?? '.tmp/outfitter-leak');
const secs = Number(process.argv[4] ?? 20);
const HOOK = `(()=>{window.__rep={added:0,removed:0,msgs:0,ro:0,listeners:0};
const W=window.WebSocket;window.WebSocket=function(...a){const s=new W(...a);s.addEventListener('message',()=>__rep.msgs++);return s;};window.WebSocket.prototype=W.prototype;Object.assign(window.WebSocket,{CONNECTING:0,OPEN:1,CLOSING:2,CLOSED:3});
__rep.sCalls=0;__rep.sChars=0;__rep.sMs=0;__rep.pCalls=0;__rep.pChars=0;__rep.pMs=0;
const js=JSON.stringify,jp=JSON.parse;
JSON.stringify=function(...a){const t=performance.now(),r=js.apply(this,a);__rep.sMs+=performance.now()-t;__rep.sCalls++;__rep.sChars+=r?.length??0;const k=(new Error().stack.split('\\n')[2]||'').replace(/^.*\\/assets\\//,'').trim();const o=(window.__who??={})[k]??={n:0,c:0};o.n++;o.c+=r?.length??0;return r;};
JSON.parse=function(...a){const t=performance.now(),r=jp.apply(this,a);__rep.pMs+=performance.now()-t;__rep.pCalls++;__rep.pChars+=String(a[0]).length;return r;};
window.__long=[];try{new PerformanceObserver(l=>{for(const e of l.getEntries())__long.push([Math.round(e.startTime),Math.round(e.duration)]);}).observe({entryTypes:['longtask']});}catch{}
const RO=window.ResizeObserver;if(RO)window.ResizeObserver=class extends RO{constructor(cb){super(cb);__rep.ro++;}};
const add=EventTarget.prototype.addEventListener;EventTarget.prototype.addEventListener=function(...a){__rep.listeners++;return add.apply(this,a);};
new MutationObserver(ms=>{for(const m of ms){for(const n of m.addedNodes)if(n.nodeType===1)__rep.added+=1+(n.querySelectorAll?.('*').length??0);for(const n of m.removedNodes)if(n.nodeType===1)__rep.removed+=1+(n.querySelectorAll?.('*').length??0);}}).observe(document,{childList:true,subtree:true});})();`;
const checks = createChecks([]); let a, staging; const rows = [];
try {
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/outfitter-leak-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control')});
  a = await launchEdge({name: 'leak-a', outDir, hooks: [HOOK], width: 2000, height: 1350, extraArgs: ['--enable-precise-memory-info', '--js-flags=--expose-gc']});
  checks.check('joined', await joinAsPilot(a, staging.url, 'Alpha'));
  console.log(JSON.stringify((await staging.command('dock')).outcome));
  console.log(JSON.stringify((await staging.command('stock')).outcome));
  console.log('PARTS', JSON.stringify((await staging.command('parts')).outcome));
  await sleep(1500);
  await a.waitForSelector('#port nav button[data-service="outfitter"]', 30000, {visible: true});
  await a.clickText('Outfitter');
  await a.waitForSelector('.outfitter-source-tabs', 30000);
  await sleep(2000);
  const shipTitle = await a.js(`document.querySelector('.ship-view-name')?.textContent`);
  console.log('ship', shipTitle);
  // Open a slot's list and leave it again: click the white star port retrofit slot (or first weapon slot).
  await a.js(`(()=>{const s=document.querySelector('[data-mount-slot="retrofit-white-star-port"]')||document.querySelector('.ship-slot[data-mount-slot]');s?.click();})()`);
  await sleep(1000);
  console.log('slot list', await a.js(`document.querySelector('.slot-title')?.textContent`));
  await a.js(`document.querySelector('[data-action=all-equipment]')?.click()`); await sleep(300);
  for (const tab of ['Dealer', 'Ship locker', 'Bonded Storage']) {
    await a.js(`[...document.querySelectorAll('.outfitter-source-tabs [role=tab]')].find(x=>x.textContent.trim().startsWith('${tab}')).click()`);
    await sleep(1500);
    await a.js(`(()=>{const g=[...document.querySelectorAll('.eq-grid')].find(g=>g.offsetParent);if(g)g.scrollTop=g.scrollHeight>g.clientHeight?Math.min(300,g.scrollHeight-g.clientHeight):0;})()`);
    await sleep(500);
    const snap = () => a.js(`(()=>{const g=[...document.querySelectorAll('.eq-grid')].find(g=>g.offsetParent);return {heap:performance.memory.usedJSHeapSize,dom:document.getElementsByTagName('*').length,img:document.images.length,
      scroll:g?g.scrollTop:-1,scrollMax:g?g.scrollHeight-g.clientHeight:-1,tiles:document.querySelectorAll('.eq-tile').length,...JSON.parse(JSON.stringify(window.__rep)),t:performance.now()}})()`);
    const s0 = await snap(); await sleep(secs * 1000); const s1 = await snap();
    const dt = (s1.t - s0.t) / 1000;
    const row = {tab, secs: Math.round(dt), heapMBperS: +((s1.heap - s0.heap) / 1048576 / dt).toFixed(2), heapMB: +(s1.heap / 1048576).toFixed(0), dom0: s0.dom, dom1: s1.dom, img0: s0.img, img1: s1.img, tiles: s1.tiles,
      msgsPerS: +((s1.msgs - s0.msgs) / dt).toFixed(1), addedNodesPerS: +((s1.added - s0.added) / dt).toFixed(0), removedNodesPerS: +((s1.removed - s0.removed) / dt).toFixed(0),
      newListenersPerS: +((s1.listeners - s0.listeners) / dt).toFixed(1), newROPerS: +((s1.ro - s0.ro) / dt).toFixed(2),
      stringifyPerS: +((s1.sCalls - s0.sCalls) / dt).toFixed(1), stringifyKBPerS: +((s1.sChars - s0.sChars) / dt / 1024).toFixed(0), stringifyMsPerS: +((s1.sMs - s0.sMs) / dt).toFixed(0),
      parsePerS: +((s1.pCalls - s0.pCalls) / dt).toFixed(1), parseKBPerS: +((s1.pChars - s0.pChars) / dt / 1024).toFixed(0), parseMsPerS: +((s1.pMs - s0.pMs) / dt).toFixed(0), scroll0: s0.scroll, scroll1: s1.scroll, scrollMax: s1.scrollMax};
    rows.push(row); console.log(JSON.stringify(row));
    await a.shot('tab-' + tab.replace(/\W+/g, '-').toLowerCase());
  }
  console.log('LONG', JSON.stringify(await a.js(`window.__long.slice(-30)`)));
  console.log('WHO', JSON.stringify(Object.entries(await a.js(`window.__who`)).sort((x, y) => y[1].c - x[1].c).slice(0, 8)));
  writeFileSync(join(outDir, 'rows.json'), JSON.stringify(rows, null, 1));
  checks.check('no page errors', a.errors.length === 0, a.errors[0]);
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(a, 'results.json');
