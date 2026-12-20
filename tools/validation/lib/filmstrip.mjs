// 1 fps filmstrip recorder for edge.mjs pages: short motion around critical moments, for review. Part of the browser test harness.
//
//   import {startFilmstrip} from './lib/filmstrip.mjs';
//   const film = await startFilmstrip(page, {outDir: join(outDir, 'filmstrips'), secrets});   // fps=1, keep=12 frames in a ring buffer
//   film.watchState({getState})        // optional: automatic moments from game state (default getState reads globalThis.b5LastState)
//   await film.moment('guards wake')   // the ~5 frames before now plus 5 after, written as ONE jpg strip (don't await to keep flying)
//   const index = await film.stop();   // flushes pending moments; returns [{label,file,time}]; writes filmstrips.json and index.html
//
// Automatic: once started, every createChecks() FAIL calls moment('FAIL: <name>') and checks.finish() calls stop().
// watchState adds moments for: mission node/objective change, local hull damage or destruction, a dialog opening,
// a system or lane change, hyperspace entry or exit. At most one moment per 3 s and 20 per run.
// Capture is cheap (CDP Page.captureScreenshot, JPEG q60, 640 px wide) and the strip is composed in the page with
// OffscreenCanvas, so no packages. Output stays under outDir (use .tmp/); labels and text are redacted with the secrets given.
import {mkdirSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {recorders, redact, sleep} from './edge.mjs';

const withTimeout = (promise, ms, what) => Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej(new Error(what + ' timed out')), ms))]);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));

// Runs in the page: frames [{t,data}] (base64 JPEG), title -> JPEG data URL of one strip.
const COMPOSE = `(async (frames,title,sub)=>{
  const imgs=await Promise.all(frames.map(f=>createImageBitmap(new Blob([Uint8Array.from(atob(f.data),ch=>ch.charCodeAt(0))],{type:'image/jpeg'}))));
  const w=imgs[0].width,h=imgs[0].height,n=imgs.length,rows=n>6?2:1,cols=Math.ceil(n/rows),bar=34,lab=22;
  const c=new OffscreenCanvas(Math.max(cols*w,640),bar+rows*(h+lab)),g=c.getContext('2d');
  g.fillStyle='#101418';g.fillRect(0,0,c.width,c.height);g.font='bold 18px sans-serif';g.textBaseline='middle';
  g.fillStyle=sub==='FAIL'?'#ff6b6b':'#e8eef4';g.fillText(title,8,bar/2);
  g.font='14px monospace';
  imgs.forEach((im,i)=>{const x=(i%cols)*w,y=bar+Math.floor(i/cols)*(h+lab);g.drawImage(im,x,y+lab);
    g.fillStyle=frames[i].mark?'#ffd166':'#9fb3c8';g.fillText('t+'+frames[i].t.toFixed(1)+'s'+(frames[i].mark?'  <- moment':''),x+6,y+lab/2);});
  const b=await c.convertToBlob({type:'image/jpeg',quality:.8});
  const buf=new Uint8Array(await b.arrayBuffer());let s='';for(let i=0;i<buf.length;i+=8192)s+=String.fromCharCode(...buf.subarray(i,i+8192));
  return btoa(s);})`;

const DEFAULT_STATE = `JSON.stringify((()=>{const s=globalThis.b5LastState;if(!s)return null;const me=s.pilots?.find(p=>p.account);
  const a=s.missionSystem?.active;return {node:a?.nodeId??a?.node??a?.objectiveType??null,run:a?.id??a?.runId??null,hull:me?.hull??null,dead:!!(me&&(me.destroyed||me.hull<=0)),
  system:s.systemId??null,hyper:s.hyper?.state??(s.hyper?'on':null),dialog:!!document.querySelector('dialog[open]')};})())`;

export async function startFilmstrip(page, {fps = 1, keep = 12, outDir, secrets = [], quality = 60, width = 640, before = 5, maxMoments = 20, debounceMs = 3000} = {}) {
  const dir = resolve(outDir ?? join(page.outDir, 'filmstrips'));
  mkdirSync(dir, {recursive: true});
  const t0 = Date.now(), ring = [], index = [], pending = new Set(), interval = 1000 / fps;
  let capMs = 0, caps = 0, running = true, lastMoment = -Infinity, taken = 0, watcher = null, seq = 0, vw = page.width;

  const loop = (async () => {
    while (running) {
      const started = Date.now();
      try {
        const r = await withTimeout(page.send('Page.captureScreenshot', {format: 'jpeg', quality, clip: {x: 0, y: 0, width: vw, height: page.height, scale: width / vw}, optimizeForSpeed: true}), 10000, 'capture');
        capMs += Date.now() - started; caps++;
        if (r.result?.data) { ring.push({t: (Date.now() - t0) / 1000, data: r.result.data}); if (ring.length > keep) ring.shift(); }
      } catch (error) { console.log('filmstrip capture failed', String(error).slice(0, 120)); }
      await sleep(Math.max(0, interval - (Date.now() - started)));
    }
  })();

  async function write(label, frames, markAt) {
    const clean = redact(label, secrets);
    if (!frames.length) return null;
    const marked = frames.map((f) => ({...f, mark: f === markAt}));
    const data = await withTimeout(page.js(`${COMPOSE}(${JSON.stringify(marked)},${JSON.stringify(clean)},${JSON.stringify(clean.startsWith('FAIL') ? 'FAIL' : '')})`), 30000, 'compose');
    const file = ++seq + '-' + clean.replace(/[^\w]+/g, '-').slice(0, 40).replace(/^-|-$/g, '') + '.jpg';
    writeFileSync(join(dir, file), Buffer.from(data, 'base64'));
    const entry = {label: clean, file, time: +((Date.now() - t0) / 1000).toFixed(1)};
    index.push(entry); console.log('filmstrip', join(dir, file));
    return entry;
  }

  const api = {
    dir, index, get stats() { return {captures: caps, avgCaptureMs: caps ? Math.round(capMs / caps) : 0, busyFraction: +(capMs / Math.max(1, Date.now() - t0)).toFixed(3)}; },
    /** Keep the frames before now, wait `after` more, write one strip. Debounced and capped unless force. */
    moment(label, {after = 5, force = false} = {}) {
      if (!running) return Promise.resolve(null);
      const now = Date.now();
      if (!force && (now - lastMoment < debounceMs || taken >= maxMoments)) return Promise.resolve(null);
      lastMoment = now; taken++;
      const frames = ring.slice(-before), markAt = frames[frames.length - 1];
      const job = (async () => {
        const need = Math.round(after * fps), deadline = Date.now() + (after + 2) * 1000 + interval;
        const base = ring.length ? ring[ring.length - 1].t : 0;
        while (running && Date.now() < deadline && ring.filter((f) => f.t > base).length < need) await sleep(100);
        const all = [...frames, ...ring.filter((f) => !frames.includes(f) && f.t > (frames.at(-1)?.t ?? -1)).slice(0, need)];
        return write(label, all, markAt ?? all[0]);
      })().catch((error) => { console.log('filmstrip failed', String(error).slice(0, 200)); return null; }).finally(() => pending.delete(job));
      pending.add(job);
      return job;
    },
    /** Poll game state and add automatic moments. getState() -> object (default: reads globalThis.b5LastState). */
    watchState({getState, everyMs = 500} = {}) {
      let prev = null;
      const read = getState ?? (async () => JSON.parse(await page.js(DEFAULT_STATE)));
      watcher = setInterval(async () => {
        let s; try { s = await read(); } catch { return; }
        if (!s) return;
        const why = [];
        if (prev) {
          if (s.node !== prev.node || s.run !== prev.run) why.push('objective/node ' + (s.node ?? 'none'));
          if (s.dead && !prev.dead) why.push('pilot destroyed');
          else if (typeof s.hull === 'number' && typeof prev.hull === 'number' && s.hull < prev.hull - 1) why.push('hull damage');
          if (s.dialog && !prev.dialog) why.push('dialog opened');
          if (s.system !== prev.system) why.push('system change');
          if (s.hyper !== prev.hyper) why.push(s.hyper ? 'hyperspace ' + s.hyper : 'hyperspace exit');
        }
        prev = s;
        if (why.length) api.moment(why[0]);
      }, everyMs);
      return api;
    },
    /** Flush pending moments, stop capturing, write filmstrips.json and index.html. Returns the index. */
    async stop() {
      if (!running) return index;
      if (watcher) clearInterval(watcher);
      await withTimeout(Promise.allSettled([...pending]), 60000, 'pending moments').catch((error) => console.log('filmstrip', String(error)));
      running = false; await withTimeout(loop, 15000, 'capture loop').catch(() => {});
      if (recorders.active === api) recorders.active = null;
      writeFileSync(join(dir, 'filmstrips.json'), JSON.stringify(index, null, 1)); console.log('filmstrip stats', JSON.stringify(api.stats));
      writeFileSync(join(dir, 'index.html'), '<!doctype html><meta charset=utf-8><title>Filmstrips</title><style>body{background:#101418;color:#cfd8e3;font:14px sans-serif;margin:12px}img{max-width:100%;display:block;margin:4px 0 18px}</style>'
        + (index.map((e) => `<h3>${esc(e.label)} <small>(run t+${e.time}s)</small></h3><img src="${esc(e.file)}">`).join('') || '<p>No moments recorded.</p>'));
      return index;
    },
  };
  recorders.active = api;
  return api;
}
