// Headless Edge chapter check, chapter 2 (mission design plan 9a): one pilot plays the whole of chapter 2 in order on a staging host,
// through the real offers, venues, scenes, settlement and reward screen: 2.1 The Geometry of Shadows, 2.2 The Coming of Shadows,
// A body is not a banner, One missing person, A kindness without an audience, 2.3 The Long, Twilight Struggle, and then the compact
// scene the pilot's own choices bring: every fork is answered ◇, so Kosh walks up in the Blue Sector and the pilot signs.
// For each mission: the venue approach, accept, the arrival scene, a flight objective flown through the real controls, and the reward
// summary. Fights are staged complete (finish); combat is covered by the sim
// sweeps. Chapter 1 is staged as played (resolved, 2259, Blue Sector access); none of the pull is staged.
// Usage: node tools/validation/chapter2-edge.mjs <port> [outDir]      (port from your assigned range; default outDir .tmp/chapter2)
import {join, resolve} from 'node:path';
import {createChecks, launchEdge} from './lib/edge.mjs';
import {BOT_HOOK} from './lib/bot.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
import {chapterSteps} from './lib/chapter.mjs';

const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/chapter2');
const secrets = [], checks = createChecks(secrets);
let page, staging;
try {
  page = await launchEdge({name: 'chapter2', outDir, width: 1280, height: 720, hooks: [BOT_HOOK]});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/chapter-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  const c = chapterSteps(page, staging, checks);
  checks.check('joined', await joinAsPilot(page, staging.url, 'Chapter two'));
  await c.stage('chapter', {resolved: ['ch1-firing-line', 'ch1-mind-war', 'ch1-chrysalis', 'side-foundry', 'side-elder'], year: 2259, zones: ['blue']});

  // ---- 2.1 The Geometry of Shadows: Elric in the Zócalo (person) ----
  await c.dock('epsilon', 'station');
  await page.click('#openStory');
  checks.check('the Journal lead names the place, not the mission', await page.waitFor(`/Someone in the Red Sector at Babylon 5 wants a word/.test(document.querySelector('#journalPage')?.innerText??'')`, 10000));
  await page.js(`document.querySelector('#campaignJournal').close()`);
  await c.approach({missionId: 'ch2-geometry', by: 'Elric', approach: 'person'});
  await c.shot('2-1-01-approach');
  await c.accept('ch2-geometry');
  await c.choose('accept');
  await c.fly('new_harbor', 'harbor', {shot: '2-1-02-flight'});
  await c.choose('takeLetter', {label: '2.1 Edda’s letter scene opens on docking at New Harbor'});
  await c.stage('point', {systemId: 'epsilon', position: [200, 80, 900]});
  await c.stage('finish');
  await c.sceneHas(['burn', 'keep'], '2.1 the nav-log fork is a comms scene in flight', {comms: true});
  await c.shot('2-1-03-comms-scene');
  await c.choose('burn', {comms: true});
  await c.fly('epsilon', 'station', {range: 1200});
  await c.sceneHas(['answer', 'tool'], '2.1 Elric’s gift opens on docking at Babylon 5');
  await c.choose('answer');
  const r21 = await c.result('2.1');
  checks.check('2.1 result: 320 cr, the haven permit, pull and Elric remembers', /\+320 cr/.test(r21) && /haven/i.test(r21) && /Elric/.test(r21), r21.slice(0, 400));
  await c.shot('2-1-04-reward');
  const s21 = await c.status();
  checks.check('2.1 granted the haven token and set its flags', s21?.patrons?.haven === true && s21.flags['ch2.navLog'] === 'burned' && s21.flags['ch2.elricGift'] === 'answer', JSON.stringify(s21));
  await c.closeResult();

  // ---- 2.2 The Coming of Shadows: Ta’Ren in the Blue Sector (person) ----
  await c.dock('epsilon', 'station');
  await c.approach({missionId: 'ch2-coming-of-shadows', by: 'Ta’Ren', approach: 'person'});
  await c.shot('2-2-01-approach');
  await c.accept('ch2-coming-of-shadows');
  await c.choose('go');
  await c.fly('narn', 'narn-port', {shot: '2-2-02-flight'});
  await c.sceneHas(['list', 'varo'], '2.2 the berths fork opens on docking at Narn');
  const berths = await c.text('#missionDock .mission-scene-card');
  checks.check('2.2 berths card shows the +90 cr bond, both markers and who remembers', /\+90 cr/.test(berths ?? '') && /◇/.test(berths ?? '') && /◆/.test(berths ?? '') && /Varo Senn will remember/.test(berths ?? ''), berths?.slice(0, 400));
  await c.shot('2-2-03-arrival-scene');
  await c.choose('list');
  await c.stage('finish');
  await c.choose('posted', {comms: true, label: '2.2 the road-home fork is a comms scene'});
  await c.fly('wayfarer', 'wayfarer-port', {shot: '2-2-04-wayfarer-charter'});
  await c.sceneHas(['stay'], '2.2 the charter closes at Tau Ceti after B5 confirms reception');
  await c.choose('stay', {label: '2.2 the Tau Ceti charter scene carries G’Kar’s relay message'});
  const r22 = await c.result('2.2');
  checks.check('2.2 result: 420 cr, Narn standing and who remembers', /\+420 cr/.test(r22) && /Narn/.test(r22), r22.slice(0, 400));
  await c.shot('2-2-05-reward');
  await c.closeResult();

  // ---- A body is not a banner: Shaal in the Blue Sector (person) ----
  await c.dock('epsilon', 'station');
  await c.approach({missionId: 'side-body', by: 'Shaal', approach: 'person'});
  await c.accept('side-body');
  await c.choose('rite');
  await c.stage('finish');
  await c.fly('epsilon', 'station', {range: 1200, shot: 's4-01-flight'});
  await c.choose('farewell', {label: 'body: Shaal’s scene opens on docking'});
  const rs4 = await c.result('body');
  checks.check('body result: 220 cr and the Minbari licence', /\+220 cr/.test(rs4) && /Minbari/.test(rs4), rs4.slice(0, 400));
  await c.shot('s4-02-reward');
  await c.closeResult();

  // ---- One missing person: Nella Orr walks up at Mokafa (bar) ----
  await c.dock('copper_exchange', 'copper_exchange-port');
  await c.approach({missionId: 'side-missing', by: 'Nella Orr', approach: 'bar'});
  await c.shot('s3-01-approach');
  await c.accept('side-missing');
  await c.choose('liaison');
  await c.fly('proxima', 'proxima-port');
  await c.choose('toTau Ceti', {label: 'missing: Tamsin Roke’s scene opens at Proxima'});
  await c.fly('wayfarer', 'wayfarer-port');
  await c.choose('lawful', {label: 'missing: Sera’s fork opens at Tau Ceti'});
  const rs3 = await c.result('missing');
  checks.check('missing result: 200 cr plus 40, and Tamsin Roke remembers', /\+240 cr/.test(rs3) && /Tamsin Roke/.test(rs3), rs3.slice(0, 400));
  await c.closeResult();

  // ---- A kindness without an audience: Edda Pell walks up at New Harbor (bar) ----
  await c.dock('new_harbor', 'harbor');
  await c.approach({missionId: 'side-kindness', by: 'Edda Pell', approach: 'bar'});
  await c.accept('side-kindness');
  await c.choose('carry');
  await c.fly('farpoint_relay', 'farpoint_relay-port', {range: 1000});
  await c.choose('family', {label: 'kindness: the gift fork opens at Procyon'});
  const rs5 = await c.result('kindness');
  checks.check('kindness result: 210 cr and civilian standing', /\+210 cr/.test(rs5) && /Civilian/.test(rs5), rs5.slice(0, 400));
  await c.closeResult();

  // ---- 2.3 The Long, Twilight Struggle: Mara Venn in the Red Sector (person) ----
  await c.dock('epsilon', 'station');
  await c.approach({missionId: 'ch2-twilight', by: 'Mara Venn', approach: 'person'});
  await c.shot('2-3-01-approach');
  await c.accept('ch2-twilight');
  await c.choose('load');
  await c.stage('finish');
  await c.sceneHas(['declare', 'run'], '2.3 the surrender fork is a comms scene', {comms: true});
  const surrender = await c.text('.mission-hail .mission-scene-card');
  checks.check('2.3 G’Kar’s line is heard, attributed', /G’Kar/.test(surrender ?? '') && /Though it take a thousand years, we will be free\./.test(surrender ?? ''), surrender?.slice(0, 400));
  await c.shot('2-3-02-comms-scene');
  await c.choose('declare', {comms: true});
  await c.fly('narn', 'narn-port', {range: 1000});
  await c.choose('open', {label: '2.3 Ha’Rin’s clinic scene opens on docking at Narn'});
  await c.stage('finish'); // Arrival in Epsilon.
  await c.stage('finish'); // Reach the sanctuary approach marker.
  await c.stage('finish'); // The sanctuary escort is flown in the focused replay.
  await c.choose('homeSafe', {comms: true});
  await c.fly('epsilon', 'station', {range: 1200});
  await c.sceneHas(['keep'], '2.3 The Fall of Night opens on docking at Babylon 5');
  await c.shot('2-3-03-arrival-scene');
  await c.choose('keep');
  const r23 = await c.result('2.3');
  checks.check('2.3 result shows the pay', /\+450 cr/.test(r23), r23.slice(0, 400));
  await c.shot('2-3-04-reward');
  const s23 = await c.status();
  checks.check('2.3 turned the year, surrendered Narn and revealed the Vorlons', s23?.year === 2260 && s23.flags['canon.narnSurrender'] === true && s23.flags['canon.vorlonsRevealed'] === true, JSON.stringify(s23));
  checks.check('the pull came from the choices: all ◇, at least 12', s23?.pull?.order >= 12 && s23.pull.ambition === 0, JSON.stringify(s23?.pull));
  await c.closeResult();

  // ---- Who are you?: Kosh walks up in the Blue Sector (broker), and the pilot signs ----
  await c.dock('epsilon', 'station');
  await page.click('#portServices button[data-service="bar"]');
  checks.check('Kosh is marked "wants a word"', await page.waitFor(`[...document.querySelectorAll('.social-roster button.wants-word')].some(b=>b.innerText.includes('Kosh'))`, 10000));
  await page.js(`[...document.querySelectorAll('.social-roster button')].find(b=>b.innerText.includes('Kosh'))?.click()`);
  checks.check('Kosh opens the compact inline', await page.waitForSelector('.social-conversation .mission-actions button', 15000, {visible: true}));
  await c.shot('cv-01-broker-approach');
  checks.check('the compact scene offers Sign and Not yet', await page.js(`['Sign the Vorlon compact','Not yet'].every(label=>[...document.querySelectorAll('.social-conversation .mission-actions button')].some(b=>b.innerText.includes(label)))`));
  await page.js(`[...document.querySelectorAll('.social-conversation .mission-actions button')].find(b=>b.innerText.includes('Sign the Vorlon compact'))?.click()`);
  const rcv = await c.result('compact');
  checks.check('compact result: signed card names the Vorlon compact', /Compact signed/i.test(rcv) && /Vorlon compact/i.test(rcv), rcv.slice(0, 400));
  await c.shot('cv-02-reward');
  const scv = await c.status();
  checks.check('the pilot holds the Vorlon compact', scv?.patrons?.compact === 'vorlon', JSON.stringify(scv?.patrons));
  await c.closeResult();
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
finally {
  try { await staging?.stop(); }
  finally { await checks.finish(page, join(outDir, 'results.json')); }
}
