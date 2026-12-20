// Headless Edge check: social areas v2 art (docs/plans/social-art-plan.md). A staging host (compact-host.mjs, real content) with the
// chapter 2 world (year 2260, pull 12): the Zocalo is crowded (Sera Imani, Kosh and Morden want a word, Garibaldi and others). Checks
// the cut-out figures (size, loaded image, head boxes, frame edges), the conversation portrait, a second v2 venue and a v1 fallback
// venue. Usage: node tools/validation/social-art-edge.mjs <port 3740-3749> [outDir]   (default outDir .tmp/social-art-shots)
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/social-art-shots');
const secrets = [], checks = createChecks(secrets);
let page, staging;

// Everything the checks need about the open venue, measured in the page.
const measure = () => page.js(`(()=>{
  const scene=document.querySelector('.social-scene'); if(!scene) return null;
  const sr=scene.getBoundingClientRect(), bg=scene.querySelector(':scope > img');
  const figures=[...scene.querySelectorAll('.social-figure')].map(f=>{
    const r=f.getBoundingClientRect(), img=f.querySelector('img');
    // Head box: the top 6-28 % of the portrait, the middle 35 % of its width (plan section 6 framing).
    const head={l:r.left+r.width*.325,r:r.left+r.width*.675,t:r.top+r.height*.06,b:r.top+r.height*.28};
    return {name:f.dataset.name,rear:f.classList.contains('rear'),w:r.width,h:r.height,left:r.left,right:r.right,top:r.top,bottom:r.bottom,loaded:!!img&&img.complete&&img.naturalWidth>0,nat:img?.naturalWidth,head,z:getComputedStyle(f).zIndex};
  });
  const markers=[...scene.querySelectorAll('.social-hotspot')].map(m=>({name:m.dataset.name,x:m.getBoundingClientRect().left+m.getBoundingClientRect().width/2}));
  return {scene:{l:sr.left,t:sr.top,w:sr.width,h:sr.height},bg:bg&&{loaded:bg.complete&&bg.naturalWidth>0,w:bg.naturalWidth,src:bg.currentSrc.split('/').pop()},figures,markers,
    v2:!!document.querySelector('.social-layout.social-v2'),roster:[...document.querySelectorAll('.social-roster button')].map(b=>b.querySelector('strong')?.innerText)};
})()`);
const overlap = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
const openBar = async () => {
  await page.js(`document.querySelector('#portServices [data-service="bar"]')?.click()`);
  return page.waitForSelector('.social-roster', 10000, {visible: true});
};
const dockAt = async (systemId, siteId) => {
  for (let attempt = 0; attempt < 4; attempt++) {
    await staging.command('dock', {systemId, siteId});
    await sleep(1500);
    if (await page.waitFor(`document.querySelector('#portServices [data-service="bar"]')`, 8000)) return true;
  }
  return false;
};

try {
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/compact-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control'), timeoutMs: 240000});
  secrets.push(...staging.secrets);
  page = await launchEdge({name: 'social-art', outDir, width: 1280, height: 720});
  checks.check('joined', await joinAsPilot(page, staging.url, 'Social art'));
  for (let attempt = 0; attempt < 5; attempt++) {
    await staging.command('chapter', {resolved: ['ch1-firing-line', 'ch1-mind-war', 'ch1-chrysalis', 'side-foundry', 'side-elder', 'ch2-geometry', 'ch2-coming-of-shadows', 'ch2-twilight'], year: 2260, zones: ['blue', 'red'], pull: {order: 12, ambition: 12}});
    const seen = (await staging.command('status', {}))?.state;
    if (seen?.pull?.order === 12 && seen.year === 2260) break;
    await sleep(2000);
  }
  checks.check('docked at Babylon 5', await dockAt('epsilon', 'station'));
  await sleep(1500);
  checks.check('bar open', await openBar());
  await page.waitFor(`document.querySelectorAll('.social-figure').length>=3`, 15000);
  await page.js(`document.querySelector('.social-approach [data-venue-control="not-now"]')?.click()`);
  await sleep(1500);

  // ---- 1. The crowded Zocalo ----
  await page.js(`document.querySelector('.social-scene')?.scrollIntoView({block:'start'})`);
  await sleep(600);
  let m = await measure();
  await page.shot('01-zocalo-v2');
  checks.check('Zocalo: v2 layout with a loaded background', m?.v2 && m.bg?.loaded && m.bg.w === 1536, JSON.stringify(m?.bg));
  checks.check('Zocalo: at least 4 present, 4 standing', m.roster.length >= 4 && m.figures.length === 4, JSON.stringify({roster: m.roster, figures: m.figures.map(f => f.name)}));
  checks.check('Zocalo: canon character present', m.roster.some(n => /Kosh|Morden|Garibaldi|Ivanova|Delenn|Franklin|Sheridan/.test(n ?? '')), m.roster.join(', '));
  checks.check('every figure has a size and its image loaded', m.figures.every(f => f.w > 20 && f.h > 20 && f.loaded), JSON.stringify(m.figures.map(f => [f.name, Math.round(f.w), Math.round(f.h), f.loaded])));
  let crowded = [];
  for (let i = 0; i < m.figures.length; i++) for (let j = i + 1; j < m.figures.length; j++) if (overlap(m.figures[i].head, m.figures[j].head)) crowded.push([m.figures[i].name, m.figures[j].name]);
  checks.check('no two head boxes overlap', crowded.length === 0, JSON.stringify(crowded));
  const S = m.scene;
  checks.check('no head cut at the top, nothing past the frame, heads right of the calm 22 %', m.figures.every(f => f.top >= S.t - 1 && f.right <= S.l + S.w + 1 && f.bottom <= S.t + S.h + 2 && f.head.l >= S.l + 0.22 * S.w), JSON.stringify(m.figures.map(f => [f.name, Math.round(f.top - S.t), Math.round((f.head.l - S.l) / S.w * 100)])));
  checks.check('rear slot is drawn behind the front slots and is smaller', (() => { const rear = m.figures.find(f => f.rear), front = m.figures.filter(f => !f.rear); return rear && front.every(f => Number(f.z) > Number(rear.z) && f.h > rear.h); })());
  checks.check('one name marker per figure', m.markers.length === m.figures.length, JSON.stringify(m.markers.map(x => x.name)));

  // ---- 2. The conversation view: click the figure (not the roster button) ----
  const kosh = m.figures.find(f => /Kosh/.test(f.name)) ?? m.figures[1];
  await page.js(`[...document.querySelectorAll('.social-figure')].find(f=>f.dataset.name===${JSON.stringify(kosh.name)})?.click()`);
  await page.waitForSelector('.social-dialogue', 8000, {visible: true});
  await sleep(2500);
  const open = await page.js(`(()=>{const p=document.querySelector('.social-speaker-portrait'),r=p?.getBoundingClientRect();return p&&{vis:!p.hidden&&r.width>0,w:r.width,h:r.height,loaded:p.complete&&p.naturalWidth>0,flip:getComputedStyle(p).transform,speaker:document.querySelector('#social-speaker')?.innerText}})()`);
  await page.js(`document.querySelector('.social-speaker-portrait')?.scrollIntoView({block:'start'})`);
  await sleep(500);
  await page.shot('02-conversation-portrait');
  checks.check('figure click opens the conversation with the larger portrait, not mirrored', open?.vis && open.loaded && open.speaker === kosh.name && open.w <= 481 && open.h <= 721 && open.w > 200 && open.flip === 'none', JSON.stringify(open));
  await page.js(`document.querySelector('.social-close')?.click()`);
  await sleep(400);

  // ---- 4. Another v2 venue ----
  if (await dockAt('new_harbor', 'harbor')) {
    await openBar();
    await sleep(1500);
    await page.js(`document.querySelector('.social-approach [data-venue-control="not-now"]')?.click()`);
    await page.js(`document.querySelector('.social-scene')?.scrollIntoView({block:'start'})`);
    await sleep(800);
    const h = await measure();
    await page.shot('04-harbor-v2');
    checks.check('harbor: v2 with loaded figures', h?.v2 && h.figures.length >= 1 && h.figures.every(f => f.loaded && f.w > 20), JSON.stringify(h?.figures?.map(f => f.name)));
  } else checks.check('docked at New Harbor', false);

  // ---- 3. A v1 fallback venue (Narn port) ----
  if (await dockAt('narn', 'narn-port')) {
    await openBar();
    await sleep(1500);
    await page.js(`document.querySelector('.social-approach [data-venue-control="not-now"]')?.click()`);
    await page.js(`document.querySelector('.social-scene')?.scrollIntoView({block:'start'})`);
    await sleep(800);
    const n = await measure();
    await page.shot('03-narn-v1-fallback');
    checks.check('narn: v1 plate, no v2 figures, anchor markers only', n && !n.v2 && n.figures.length === 0 && n.bg?.loaded && !/v2/.test(n.bg.src) && n.markers.length >= 1, JSON.stringify({bg: n?.bg, markers: n?.markers?.length, v2: n?.v2}));
  } else checks.check('docked at Narn port', false);
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) {
  checks.check('script ran to the end', false, String(error?.stack ?? error));
  try { await page?.shot('error'); } catch {}
} finally {
  try { await staging?.stop(); }
  finally {
    if (page) await checks.finish(page, join(outDir, 'results.json'));
    else process.exitCode = 1;
  }
}
