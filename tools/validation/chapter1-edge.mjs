// Headless Edge chapter check, chapter 1 (mission design plan 9a): one pilot plays the whole of chapter 1 in order on a staging host,
// through the real offers, venues, scenes, settlement and reward screen: 1.1 Midnight on the Firing Line, 1.2 Mind War, 1.3 Chrysalis,
// A foundry with an empty bin, What an elder owes. For each mission: the venue approach, accept, the arrival scene, a flight objective
// flown through the real controls, and the reward summary. Fights are staged complete (finish); they are flown in the sim sweeps.
// Usage: node tools/validation/chapter1-edge.mjs <port> [outDir] [--stage-travel]
// --stage-travel isolates the venue, scene and settlement UX from ambient combat. The normal run flies each approach.
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {BOT_HOOK} from './lib/bot.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
import {chapterSteps} from './lib/chapter.mjs';

const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/chapter1');
const secrets = [], checks = createChecks(secrets);
let page, staging;
try {
  page = await launchEdge({name: 'chapter1', outDir, height: 1000, hooks: [BOT_HOOK]});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/chapter-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control'), timeoutMs: 120000});
  secrets.push(...staging.secrets);
  const c = chapterSteps(page, staging, checks);
  const approachPort = process.argv.includes('--stage-travel')
    ? (systemId, siteId) => c.dock(systemId, siteId, 'staged arrival at ' + systemId + '/' + siteId)
    : c.fly;
  checks.check('joined', await joinAsPilot(page, staging.url, 'Chapter one'));

  // ---- 1.1 Midnight on the Firing Line: Mara Venn in the Red Sector (person) ----
  await c.dock('epsilon', 'station');
  await page.click('#openStory');
  checks.check('the Journal lead names the Red Sector, not the mission', await page.waitFor(`/, Red Sector at Babylon 5/.test(document.querySelector('#journalPage')?.innerText??'')`, 10000));
  await page.js(`document.querySelector('#campaignJournal').close()`);
  await c.approach({missionId: 'ch1-firing-line', by: 'Mara Venn', approach: 'person'});
  await c.shot('1-1-01-approach');
  await c.accept('ch1-firing-line');
  await c.choose('carry');
  await approachPort('new_harbor', 'harbor', {shot: '1-1-02-flight'});
  await c.sceneHas(['truth', 'company'], '1.1 report scene opens on docking with both forks');
  const card = await c.text('#missionDock .mission-scene-card');
  checks.check('1.1 fork card shows the bonus, both markers and who remembers', /\+60 cr/.test(card ?? '') && /◇/.test(card ?? '') && /◆/.test(card ?? '') && /Mara Venn will remember/.test(card ?? ''), card?.slice(0, 400));
  await c.shot('1-1-03-arrival-scene');
  await c.choose('truth');
  await c.stage('finish');
  await c.dock('epsilon', 'station', '1.1 back at Babylon 5 after the trader run');
  await c.sceneHas(['garibaldi', 'londo'], '1.1 flight-recorder scene opens at Babylon 5');
  await c.choose('garibaldi');
  const r11 = await c.result('1.1');
  checks.check('1.1 result: 150 cr, civilian standing, pull and who remembers', /\+150 cr/.test(r11) && /Civilian/.test(r11) && /Garibaldi/.test(r11), r11.slice(0, 400));
  await c.shot('1-1-04-reward');
  const s11 = await c.status();
  checks.check('1.1 granted the Blue Sector and set its flags', s11?.access?.epsilon?.includes('blue') && s11.flags['ch1.report'] === true && s11.flags['ch1.raiderLog'] === 'garibaldi', JSON.stringify(s11));
  await c.closeResult();

  // ---- 1.2 Mind War: Iona Vale walks up at the Tide Table (bar) ----
  await c.dock('new_harbor', 'harbor');
  await c.approach({missionId: 'ch1-mind-war', by: 'Iona Vale', approach: 'bar'});
  await c.shot('1-2-01-approach');
  await c.accept('ch1-mind-war');
  await c.choose('fly');
  await c.sceneHas(['later', 'both'], '1.2 the Corps call opens');
  await c.choose('later');
  await c.stage('finish');
  await c.stage('point', {systemId: 'wayfarer', position: [400, 80, 2200]});
  await approachPort('wayfarer', 'wayfarer-port', {shot: '1-2-02-flight'});
  await c.sceneHas(['register', 'unregistered'], '1.2 the fork opens on the ramp at Cutter Anchorage');
  await c.shot('1-2-03-ramp');
  await c.choose('unregistered');
  await c.choose('homeward', {label: '1.2 Iona ashore scene at Cutter Anchorage'});
  const r12 = await c.result('1.2');
  checks.check('1.2 pays the charter and Iona’s fee at Tau Ceti', /\+260 cr/.test(r12), r12.slice(0, 400));
  await c.shot('1-2-04-reward');
  await c.closeResult();

  // ---- 1.3 Chrysalis: Michael Garibaldi in the Red Sector (person) ----
  await c.dock('epsilon', 'station');
  await c.approach({missionId: 'ch1-chrysalis', by: 'Michael Garibaldi', approach: 'person'});
  await c.shot('1-3-01-approach');
  await c.accept('ch1-chrysalis');
  await c.sceneHas(['want', 'duty'], 'Morden approaches on the return to Babylon 5');
  await c.choose('want');
  await c.choose('go');
  await approachPort('wayfarer', 'wayfarer-port');
  await c.sceneHas(['turnover', 'hide'], '1.3 Rusk’s scene opens on docking');
  await c.choose('hide');
  await c.stage('finish'); // At the crates by Io. The escort's warning and the loss run on the mission clock (85 s and 38 s).
  await sleep(130000);
  await c.stage('finish'); // Out through the gate to Babylon 5.
  await approachPort('epsilon', 'station', {range: 1200, shot: '1-3-02-flight'});
  await c.sceneHas(['command'], '1.3 the bar witness scene opens on docking');
  const bar = await c.text('#missionDock .mission-scene-card');
  checks.check('1.3 Kosh’s line is heard, attributed', /Kosh/.test(bar ?? '') && /And so it begins\./.test(bar ?? ''), bar?.slice(0, 300));
  await c.shot('1-3-03-arrival-scene');
  await c.choose('command');
  await c.choose('whole');
  const r13 = await c.result('1.3');
  checks.check('1.3 result shows the courier pay', /\+260 cr/.test(r13), r13.slice(0, 400));
  await c.shot('1-3-04-reward');
  const s13 = await c.status();
  checks.check('1.3 turned the year and opened Down Below', s13?.year === 2259 && s13.access?.epsilon?.includes('downBelow'), JSON.stringify(s13));
  await c.closeResult();

  // ---- A foundry with an empty bin: Oren Pell walks up at Kilo (bar) ----
  await c.dock('epsilon', 'surface');
  await c.approach({missionId: 'side-foundry', by: 'Oren Pell', approach: 'bar'});
  await c.shot('s1-01-approach');
  await c.accept('side-foundry');
  await c.choose('fill');
  await staging.command('give', {commodityId: 'tungsten-concentrate', quantity: 2});
  await approachPort('epsilon', 'surface', {range: 1200, shot: 's1-02-flight'});
  await c.sceneHas(['posted', 'shortage'], 'foundry price scene opens when the ore is delivered');
  await c.choose('posted');
  const rs1 = await c.result('foundry');
  checks.check('foundry result: 70 cr and Oren remembers', /\+70 cr/.test(rs1) && /Oren Pell/.test(rs1), rs1.slice(0, 400));
  await c.shot('s1-03-reward');
  await c.closeResult();

  // ---- What an elder owes: Gwen at Tau Ceti (person; needs the Blue Sector access 1.1 granted) ----
  await approachPort('wayfarer', 'wayfarer-port', {shot: 's2-02-flight'});
  await c.approach({missionId: 'side-elder', by: 'Kessa Dorn', approach: 'person'});
  await c.shot('s2-01-approach');
  await c.accept('side-elder');
  await c.choose('custom', {label: 'elder: the passage fork opens at Tau Ceti'});
  await c.dock('epsilon', 'station', 'elder: the plant reaches Babylon 5');
  await c.choose('observe', {label: 'elder: the rite scene opens'});
  const rs2 = await c.result('elder');
  checks.check('elder result: 130 cr and the Narn licence', /\+130 cr/.test(rs2) && /Narn/.test(rs2), rs2.slice(0, 400));
  await c.shot('s2-03-reward');
  await c.closeResult();
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, 'results.json');
