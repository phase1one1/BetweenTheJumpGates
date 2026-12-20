// Headless Edge, scene presentation (owner 2026-11-29): plays chapter 2 mission 2.3 on a staging host to its final scene and shoots, at
// 1280x720 and 390x800: a fork comms scene (two buttons with consequences), the final scene card, the leave guard, and the chapter-end card.
// Usage: node tools/validation/scene-presentation-edge.mjs <port> [outDir]      (default outDir .tmp/scene-presentation)
import {join, resolve} from 'node:path';
import {writeFileSync} from 'node:fs';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {BOT_HOOK} from './lib/bot.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
import {chapterSteps} from './lib/chapter.mjs';

const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/scene-presentation');
const secrets = [], checks = createChecks(secrets);
let page, staging;
const sizes = [['d', 1280, 720, false], ['m', 390, 800, true]];
const both = async (name, before) => {
  for (const [tag, w, h, mobile] of sizes) {
    await page.setViewport(w, h, mobile);
    await sleep(500);
    await before?.();
    await page.shot(name + '-' + tag);
  }
  await page.setViewport(1280, 720, false);
  await sleep(300);
};
const top = () => page.js(`document.querySelector('#portScroll')&&(document.querySelector('#portScroll').scrollTop=0)`);
try {
  page = await launchEdge({name: 'scene-presentation', outDir, width: 1280, height: 720, hooks: [BOT_HOOK]});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/chapter-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  const c = chapterSteps(page, staging, checks);
  checks.check('joined', await joinAsPilot(page, staging.url, 'Scene review'));
  await c.stage('chapter', {resolved: ['ch1-firing-line', 'ch1-mind-war', 'ch1-chrysalis', 'side-foundry', 'side-elder', 'ch2-geometry', 'ch2-coming-of-shadows'], year: 2259, zones: ['blue']});
  await c.dock('epsilon', 'station');
  await c.approach({missionId: 'ch2-twilight', by: 'Mara Venn', approach: 'person'});
  await c.accept('ch2-twilight');
  await c.choose('load');
  await c.stage('finish');
  await c.sceneHas(['declare', 'run'], 'fork comms scene', {comms: true});
  await both('1-fork-comms', () => page.js(`(()=>{const h=document.querySelector('.mission-hail');h.style.maxHeight='80vh';h.scrollTop=h.scrollHeight;})()`));
  await page.js(`document.querySelector('.mission-hail').style.maxHeight=''`);
  await c.choose('declare', {comms: true});
  await c.fly('narn', 'narn-port', {range: 1000});
  await c.choose('open', {label: 'clinic scene'});
  await c.stage('finish');
  await c.stage('finish');
  await c.stage('finish');
  await c.choose('homeSafe', {comms: true});
  await c.fly('epsilon', 'station', {range: 1200});
  await c.sceneHas(['keep'], 'final scene opens');
  await both('2-scene-card', top);
  const card = await c.text('#missionDock .mission-scene-card');
  checks.check('card leads with the scene title and place', /^[^\n]*\n?[^\n]*\nThe fall of night · /.test(card ?? '') || /The fall of night · /.test(card ?? ''), card?.slice(0, 120));
  const buttonText = await page.js(`document.querySelector('#missionDock .mission-scene-card button')?.innerText`);
  checks.check('button shows label and consequence', /\n/.test(buttonText ?? ''), buttonText);
  await page.clickText('Request departure');
  checks.check('guard opens', await page.waitFor(`!!document.querySelector('#departureCatch')?.open`, 5000));
  await both('3-leave-guard');
  const guard = await c.text('#departureCatch');
  checks.check('guard names the scene and leave note', /An open scene here: The fall of night/.test(guard ?? '') && /Leave · finish it later/.test(guard ?? '') && /Journal/.test(guard ?? ''), guard);
  await page.js(`document.querySelector('#departureCatch').close()`);
  await sleep(400);
  await c.choose('keep');
  const result = await c.result('2.3');
  checks.check('chapter-end card', /Chapter 2 complete/i.test(result), result.slice(0, 200));
  await both('4-chapter-end', () => page.js(`document.querySelector('#missionResult').scrollTop=0`));
  await c.closeResult();
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
  // One contact sheet of the eight shots (desktop row, then mobile row).
  const names = ['1-fork-comms', '2-scene-card', '3-leave-guard', '4-chapter-end'];
  const img = (n, t) => `<img src="${n}-${t}.png" style="height:${t === 'd' ? 300 : 520}px;margin:4px">`;
  writeFileSync(join(outDir, 'contact.html'), `<body style="background:#222;margin:0"><div>${names.map((n) => img(n, 'd')).join('')}</div><div>${names.map((n) => img(n, 'm')).join('')}</div>`);
  await page.setViewport(1900, 900, false);
  await page.goto('file:///' + join(outDir, 'contact.html').replace(/\\/g, '/'));
  await sleep(1000);
  await page.shot('contact-sheet');
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, 'results.json');
