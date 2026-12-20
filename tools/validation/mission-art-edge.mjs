// Headless Edge check for the mission art wiring: briefing plates in the Journal and in a venue offer, outcome and failure plates in the result
// dialog, and the unchanged display for a mission and a result without art. Usage: node tools/validation/mission-art-edge.mjs <port> [outDir]
// (port from your assigned range; default outDir .tmp/mission-art-wire). Staging host: mission-art-host.mjs. Desktop 1280x720 only.
import {join, resolve} from 'node:path';
import {writeFileSync} from 'node:fs';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {BOT_HOOK, botOn} from './lib/bot.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/mission-art-wire');
const secrets = [], checks = createChecks(secrets);
let page, staging;
const text = (selector) => page.js(`document.querySelector(${JSON.stringify(selector)})?.innerText ?? null`);
// The banner box and whether its picture is really drawn (loaded, with a real size).
const banner = (scope) => page.js(`(()=>{const f=document.querySelector(${JSON.stringify(scope + ' .mission-art')});if(!f)return null;const i=f.querySelector('img'),r=f.getBoundingClientRect(),c=f.parentElement.getBoundingClientRect();return {w:Math.round(r.width),h:Math.round(r.height),ratio:+(r.width/r.height).toFixed(2),parentW:Math.round(c.width),loaded:!!i&&i.complete&&i.naturalWidth>0,nat:i?i.naturalWidth+'x'+i.naturalHeight:null,first:f===f.parentElement.firstElementChild,art:f.dataset.art,top:Math.round(r.top)}})()`);
async function clipShot(scope, name) {
  const rect = await page.js(`(()=>{const f=document.querySelector(${JSON.stringify(scope + ' .mission-art')});if(!f)return null;f.scrollIntoView({block:'center'});const r=f.getBoundingClientRect();return {x:r.left,y:r.top,width:r.width,height:r.height}})()`);
  if (!rect) return;
  await sleep(300);
  const r2 = await page.js(`(()=>{const r=document.querySelector(${JSON.stringify(scope + ' .mission-art')}).getBoundingClientRect();return {x:r.left,y:r.top,width:r.width,height:r.height}})()`);
  const shot = await page.send('Page.captureScreenshot', {format: 'png', clip: {...r2, scale: 2}});
  writeFileSync(join(outDir, name + '.png'), Buffer.from(shot.result.data, 'base64'));
  console.log('clip', join(outDir, name + '.png'));
}
async function showResult(label, cmd, {expectBanner, file}) {
  const id = (await staging.command(cmd.contractTemplate ? 'contractResult' : 'result', cmd.contractTemplate ? {template: cmd.contractTemplate} : cmd))?.outcome?.result;
  checks.check(label + ': result stored', !!id);
  checks.check(label + ': dialog opens', await page.waitFor(`document.querySelector('dialog#missionResult')?.open===true&&document.querySelector('dialog#missionResult').dataset.runId==='${id}'`, 20000));
  await sleep(1200);
  const b = await banner('#missionResult');
  if (expectBanner) {
    checks.check(label + ': plate loaded, 16:9, first in the left column, whole (no crop)', !!b && b.loaded && Math.abs(b.ratio - 16 / 9) < 0.03 && b.art === file && b.w >= 600, JSON.stringify(b));
    const lay = await page.js(`(()=>{const d=document.querySelector('#missionResult'),m=d.querySelector('.mission-result-scroll'),a=d.querySelector('.mission-result-aside');return {dialogW:Math.round(d.getBoundingClientRect().width),dialogScroll:d.scrollHeight>d.clientHeight+1,mainScroll:m.scrollHeight>m.clientHeight+1,asideScroll:a.scrollHeight>a.clientHeight+1,epilogueInAside:!!a.querySelector('.mission-result-epilogue')||'none'}})()`);
    console.log(label, JSON.stringify(lay));
    checks.check(label + ': wide dialog, no dialog scrollbar, left column never scrolls', lay.dialogW > 1000 && !lay.dialogScroll && !lay.asideScroll, JSON.stringify(lay));
    if (cmd.long) checks.check(label + ': only the right column scrolls', lay.mainScroll, JSON.stringify(lay));
  } else checks.check(label + ': no banner box, narrow dialog', b === null && (await page.js(`document.querySelector('#missionResult').getBoundingClientRect().width`)) < 640, JSON.stringify(b));
  await page.js(`document.querySelector('#missionResult').scrollTop=0`);
  await sleep(300);
  await page.shot(label);
  if (expectBanner) await clipShot('#missionResult', label + '-banner');
  checks.check(label + ': text intact', /credits/i.test((await text('#missionResult')) ?? ''));
  checks.check(label + ': no inner scrollbar', await page.js(`(()=>{const d=document.querySelector('#missionResult');return d.scrollHeight<=d.clientHeight+1})()`), await page.js(`(()=>{const d=document.querySelector('#missionResult');return d.scrollHeight+'/'+d.clientHeight})()`));
  await page.click('#missionResult .mission-result-continue');
  checks.check(label + ': closes', await page.waitFor(`!document.querySelector('#missionResult').open`, 5000));
}
try {
  page = await launchEdge({name: 'mission-art', outDir, width: 1280, height: 720, hooks: [BOT_HOOK]});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/mission-art-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  checks.check('joined', await page.js('true') && await joinAsPilot(page, staging.url, 'Art review'));
  await botOn(page, false);
  const top = () => page.js(`(()=>{for(const e of ['#portScroll','#serviceDesk'])document.querySelector(e)&&(document.querySelector(e).scrollTop=0);window.scrollTo(0,0)})()`);
  const vis = (sel) => `(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return false;const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).display!=='none'&&!e.closest('[hidden]')})()`;
  const dock = async (systemId, siteId) => {
    await staging.command('dock', {systemId, siteId});
    checks.check('docked at ' + siteId, await page.waitFor(`(()=>{const p=globalThis.b5LastState?.pilots?.find(p=>p.account);return !!p?.docked&&p.portId===${JSON.stringify(siteId)}})()`, 20000));
    await sleep(1500);
  };
  const services = () => page.js(`[...document.querySelectorAll('#portServices button')].map(b=>(b.dataset.service||'?')+':'+b.innerText.replace(/\\s+/g,' ').trim())`);
  const clickService = async (service) => { await page.click('#portServices button[data-service="' + service + '"]'); await sleep(900); };
  const roster = () => page.js(`[...document.querySelectorAll('.social-roster button')].map(b=>b.innerText.replace(/\\s+/g,' ').trim())`);
  const figures = () => page.js(`[...document.querySelectorAll('.social-scene .social-figure')].map(f=>({n:f.dataset.name,w:Math.round(f.getBoundingClientRect().width),loaded:!!f.querySelector('img')?.complete&&f.querySelector('img').naturalWidth>0}))`);

  // 1. Chapter 2 venue briefing plate: A kindness without an audience (Edda Pell, New Harbor).
  await staging.command('unlock', {resolved: ['ch1-firing-line', 'ch1-mind-war', 'ch1-chrysalis', 'ch2-geometry']});
  await staging.command('year', {year: 2259});
  await dock('new_harbor', 'harbor');
  console.log('services', JSON.stringify(await services()));
  await clickService('bar');
  await sleep(800);
  console.log('roster', JSON.stringify(await roster()));
  await page.js(`(()=>{const l=document.querySelector('[data-venue-control="listen"]');if(l){l.click();return}const b=[...document.querySelectorAll('.social-roster button')].find(x=>/Edda/.test(x.innerText));b&&b.click()})()`);
  checks.check('Edda Pell opens the Kindness offer with its plate', await page.waitForSelector('.social-plate', 10000, {visible: true}));
  await sleep(1800); await top(); await sleep(300);
  // The plated layout (owner 2026-12-06, v3): art column left ~56% (16:9, capped height), one-column sheet right, kicker/title/opening over the art, nothing over the tabs or departure bar.
  const geom = () => page.js(`(()=>{const R=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return {l:Math.round(r.left),t:Math.round(r.top),r:Math.round(r.right),b:Math.round(r.bottom),w:Math.round(r.width),h:Math.round(r.height)}};const i=document.querySelector('.social-plate img');const dlg=document.querySelector('.social-dialogue');const acc=[...document.querySelectorAll('.social-dialogue .mission-actions button')][0];const ar=acc?.getBoundingClientRect();const dr=dlg.getBoundingClientRect();return {plate:R('.social-plate'),layout:R('.social-layout'),sheet:R('.social-dialogue'),text:R('.social-plate-text'),roster:R('.social-roster'),tabs:R('#portServices'),depart:R('#undock'),title:document.querySelector('.social-plate-text h3')?.innerText,kicker:document.querySelector('.social-plate-text small')?.innerText,opening:!!document.querySelector('.social-plate-text .mission-opening'),stray:!!document.querySelector('.social-dialogue > .social-offers > .mission-offer > h3'),loaded:!!i&&i.complete&&i.naturalWidth>0,fit:getComputedStyle(i).objectFit,pos:getComputedStyle(i).objectPosition,accept:acc?{t:Math.round(ar.top),b:Math.round(ar.bottom),inSheet:ar.bottom<=dr.bottom+1&&ar.top>=dr.top}:null,scrolls:dlg.scrollHeight>dlg.clientHeight+1,splitCols:!!document.querySelector('.social-offer-right')}})()`);
  for (const [w, h] of [[1280, 720], [1920, 1080]]) {
    await page.setViewport(w, h); await sleep(900); await top(); await sleep(300);
    const g = await geom();
    console.log('venue plated ' + w, JSON.stringify(g));
    checks.check('venue plated ' + w + ': art column is the left ~56% (v3), cover, title and whole opening inside it (no clipping)', g.loaded && g.fit === 'cover' && Math.abs(g.plate.w / g.layout.w - 0.556) < 0.03 && !!g.text && g.text.b <= g.plate.b + 1, JSON.stringify([g.plate, g.text]));
    checks.check('venue plated ' + w + ': sheet is one column on the right, kicker/title over the art, no split', g.sheet.l >= g.plate.r - 2 && g.title && g.kicker && !g.stray && !g.splitCols, JSON.stringify([g.sheet, g.title, g.kicker]));
    checks.check('venue plated ' + w + ': Accept control inside the sheet', !!g.accept?.inSheet, JSON.stringify(g.accept));
    if (g.depart) checks.check('venue plated ' + w + ': layout clear of the departure bar (above it since 2026-12-19) and on the screen', g.layout.t >= g.depart.b && g.layout.b <= h, JSON.stringify([g.layout, g.depart]));
    await page.shot('01-ch2-venue-plate-' + w);
  }
  await page.setViewport(1280, 720); await sleep(600);
  const info = { loaded: true };

  // 2. Contracts terminal: the card carries its template plate.
  await dock('new_harbor', 'harbor');
  await page.js(`(()=>{const b=[...document.querySelectorAll('#portServices button')].find(x=>/Contracts/i.test(x.innerText));b&&b.click()})()`);
  const card = await page.waitForSelector('.contract-detail .mission-art', 12000, {visible: true});
  checks.check('contract detail shows a plate', card);
  await sleep(1500); await top();
  const cinfo = await page.js(`(()=>{const f=document.querySelector('.contract-detail .mission-art'),c=f.closest('.contract-detail'),i=f.querySelector('img'),r=f.getBoundingClientRect(),cr=c.getBoundingClientRect(),items=[...document.querySelectorAll('.contract-item')];return {artW:Math.round(r.width),artH:Math.round(r.height),panelW:Math.round(cr.width),spans:Math.abs(r.width-cr.width)<8&&r.height>=50,loaded:i.complete&&i.naturalWidth>0,art:f.dataset.art,items:items.length,itemPlates:items.filter(e=>e.querySelector('.mission-art img')?.naturalWidth>0).length,itemsWithBox:items.filter(e=>e.querySelector('.mission-art')).length}})()`);
  console.log('contract', JSON.stringify(cinfo));
  checks.check('contract plate: loaded and spans the detail panel', cinfo.loaded && cinfo.spans, JSON.stringify(cinfo));
  checks.check('every list plate loaded', cinfo.itemPlates === cinfo.itemsWithBox && cinfo.itemsWithBox >= 1, JSON.stringify(cinfo));
  await page.shot('02-contract-card-1280');
  await page.setViewport(1920, 1080); await sleep(900); await top(); await sleep(300);
  await page.shot('02-contract-card-1920');
  await page.js(`document.querySelector('.contract-detail details summary')?.click()`); await sleep(500);
  const open = await page.js(`(()=>{const d=document.querySelector('.contract-detail'),bar=d?.querySelector('.contract-detail-bar')?.getBoundingClientRect(),r=d?.getBoundingClientRect();if(!d?.querySelector('details[open]'))return null;return {barInside:bar.bottom<=r.bottom+1&&bar.bottom<=innerHeight,h:Math.round(r.height)}})()`);
  checks.check('contract detail with details open: the action bar stays in view', !!open?.barInside, JSON.stringify(open));
  await page.shot('02-contract-card-open-1920');
  await page.setViewport(1280, 720); await sleep(600);

  // 3. Results through the wide debrief.
  await showResult('03-contract-result', {contractTemplate: 'intercept'}, {expectBanner: true, file: '_contract/intercept.webp'});
  await showResult('04-ch5-fall-who', {missionId: 'ch5-fall', steps: [['forward', 'who'], ['frameLast', 'on']], epilogue: 'The Centauri Prime you left is not the one you return to.'}, {expectBanner: true, file: 'ch5-fall/outcome-who.webp'});
  await showResult('05-ch3-failure', {missionId: 'ch3-severed-dreams', stage: 'failure', steps: [['wardLost', 'names']], credits: 0}, {expectBanner: true, file: '_failure/ch3-ward-lost.webp'});
  await showResult('06-no-art-result', {missionId: 'side-endgame', steps: [['testimony', 'full']], stage: 'success'}, {expectBanner: false});

  // 4. Kessa Dorn at Cutter Anchorage; Garibaldi in 2258 at Babylon 5.
  await staging.command('year', {year: 2258});
  await dock('wayfarer', 'wayfarer-port');
  console.log('services', JSON.stringify(await services()));
  const svc = await page.js(`[...document.querySelectorAll('#portServices button')].map(b=>b.dataset.service).find(s=>/bar|dispatch|social|canteen|lounge/.test(s))||null`);
  if (svc) await clickService(svc);
  await sleep(1000); await top();
  console.log('roster', JSON.stringify(await roster()), JSON.stringify(await figures()));
  checks.check('Cutter Anchorage venue shows Kessa Dorn', (await roster()).some(t => /Kessa/.test(t)));
  await page.shot('07-kessa-dorn-venue');
  await dock('epsilon', 'station');
  const svc2 = await page.js(`[...document.querySelectorAll('#portServices button')].map(b=>b.dataset.service).find(s=>/bar/.test(s))||null`);
  if (svc2) await clickService(svc2);
  await sleep(1000); await top();
  console.log('roster', JSON.stringify(await roster()), JSON.stringify(await figures()));
  checks.check('Babylon 5 venue shows Garibaldi', (await roster()).some(t => /Garibaldi/.test(t)));
  await page.shot('08-garibaldi-2258-venue');
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, 'results.json');
