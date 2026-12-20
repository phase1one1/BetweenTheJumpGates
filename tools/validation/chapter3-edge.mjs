// Headless Edge chapter check, chapter 3 (mission design plan 9a): real offers, venues and scenes on a staging host.
// Phase A: 3.1 Severed Dreams, offered by Dr. Franklin in the Red Sector (person): approach, accept, the clinic scene, the cutter fight
// staged complete, and the lane scene that follows. Phase B (a fresh host): 3.3 Shadow Dancing, offered by Sheridan in the Blue Sector,
// with chapter 2 and 3.1/3.2 staged as played and the Vorlon compact signed: the call finds the pilot and the Vorlon route opens (Quill).
// Fights are staged complete (finish); the whole of each fight and leg is covered by the sim sweeps. None of the pull is staged.
// Usage: node tools/validation/chapter3-edge.mjs <port> [outDir]      (port from your assigned range; default outDir .tmp/chapter3)
import {join, resolve} from 'node:path';
import {createChecks, launchEdge} from './lib/edge.mjs';
import {BOT_HOOK} from './lib/bot.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
import {chapterSteps} from './lib/chapter.mjs';

const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/chapter3');
const secrets = [], checks = createChecks(secrets);
const chapterOne = ['ch1-firing-line', 'ch1-mind-war', 'ch1-chrysalis', 'side-foundry', 'side-elder'];
const chapterTwo = ['ch2-geometry', 'ch2-coming-of-shadows', 'ch2-twilight', 'side-body', 'side-missing', 'side-kindness'];
let page, staging;
const host = async (port, root) => {
  await staging?.stop();
  staging = await startStagingHost({script: 'tools/validation/chapter-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control' + port)});
  secrets.push(...staging.secrets);
  return chapterSteps(page, staging, checks);
};
try {
  page = await launchEdge({name: 'chapter3', outDir, width: 1280, height: 720, hooks: [BOT_HOOK]});
  const root = await buildClient(join(outDir, 'client'));

  // ---- 3.1 Severed Dreams: Franklin in the Red Sector (person) ----
  let c = await host(base, root);
  checks.check('joined (3.1)', await joinAsPilot(page, staging.url, 'Chapter three'));
  await c.stage('chapter', {resolved: [...chapterOne, ...chapterTwo.filter((id) => id !== 'compact-vorlon')], year: 2260, zones: ['red', 'blue']});
  await c.dock('epsilon', 'station');
  await c.approach({missionId: 'ch3-severed-dreams', by: 'Franklin', approach: 'person'});
  await c.shot('3-1-01-approach');
  await c.accept('ch3-severed-dreams');
  await c.sceneHas(['cover'], '3.1 the clinic scene opens at Babylon 5');
  await c.shot('3-1-02-arrival-scene');
  await c.choose('cover');
  await c.stage('finish');
  const s31 = await c.status();
  checks.check('3.1 is in flight after the cover choice', s31?.mission === 'ch3-severed-dreams' && s31.node !== 'transfer', JSON.stringify({mission: s31?.mission, node: s31?.node}));

  // ---- 3.3 Shadow Dancing: Sheridan in the Blue Sector (person), Vorlon route ----
  c = await host(base + 20, root);
  checks.check('joined (3.3)', await joinAsPilot(page, staging.url, 'Chapter three b'));
  await c.stage('chapter', {resolved: [...chapterOne, ...chapterTwo, 'ch3-severed-dreams', 'ch3-ship-of-tears'], year: 2260, zones: ['red', 'blue'], flags: {'canon.vorlonsRevealed': true}, pull: {order: 12, ambition: 0}});
  await c.dock('epsilon', 'station');
  await page.click('#portServices button[data-service="bar"]');
  checks.check('Kosh is marked "wants a word" for the Vorlon compact', await page.waitFor(`[...document.querySelectorAll('.social-roster button.wants-word')].some(b=>b.innerText.includes('Kosh'))`, 10000));
  await page.js(`[...document.querySelectorAll('.social-roster button')].find(b=>b.innerText.includes('Kosh'))?.click()`);
  checks.check('Kosh opens the Vorlon compact inline', await page.waitForSelector('.social-conversation .mission-actions button', 15000, {visible: true}));
  checks.check('the inline scene offers to sign the Vorlon compact', await page.js(`[...document.querySelectorAll('.social-conversation .mission-actions button')].some(b=>b.innerText.includes('Sign the Vorlon compact'))`));
  await page.js(`[...document.querySelectorAll('.social-conversation .mission-actions button')].find(b=>b.innerText.includes('Sign the Vorlon compact'))?.click()`);
  checks.check('Vorlon compact signing shows its result card', await page.waitFor(`/Compact signed/i.test(document.querySelector('#missionResult')?.innerText??'')`, 20000));
  const compactStatus = await c.status();
  checks.check('the pilot holds the Vorlon compact before 3.3', compactStatus?.patrons?.compact === 'vorlon', JSON.stringify(compactStatus?.patrons));
  await page.click('#missionResult .mission-result-continue');
  checks.check('Vorlon compact result closes', await page.waitFor(`!document.querySelector('#missionResult').open`, 5000));
  await c.approach({missionId: 'ch3-shadow-dancing', by: 'Sheridan', approach: 'person'});
  await c.shot('3-3-01-approach');
  await c.accept('ch3-shadow-dancing');
  await c.sceneHas(['muster'], '3.3 the Vorlon route opens with Quill’s message (route scene)');
  const route = await c.text('#missionDock .mission-scene-card');
  checks.check('3.3 route scene names the Army of Light and Quill', /Quill/.test(route ?? '') && /Minbari/.test(route ?? ''), route?.slice(0, 300));
  await c.shot('3-3-02-route-scene');
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
finally {
  try { await staging?.stop(); }
  finally { await checks.finish(page, join(outDir, 'results.json')); }
}
