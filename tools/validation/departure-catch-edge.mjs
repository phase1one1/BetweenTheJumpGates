// Headless Edge, departure catch (plan 3.5), on the real shipped missions through the chapter staging host (chapter-host.mjs):
//   A. ch1-firing-line 'charter' at Babylon 5 (one answer): the catch offers that answer; answering inside it closes the catch, the pilot
//      stays docked and the answered view shows.
//   B. side-elder 'passage' at Cutter Anchorage (two answers, Kessa Dorn): Request departure with the scene unanswered opens the catch
//      over the landing screen. It names who speaks and gives a quote, offers "Open the scene" and "Leave · finish it later". Open returns
//      to the scene; Leave departs. In flight the Journal and the HUD say who is waiting and where, and Navigate works. Docking again brings
//      the scene tab and the catch back.
// Usage: node tools/validation/departure-catch-edge.mjs <port> [outDir]      (port from your assigned range; default outDir .tmp/departure-catch)
// The staging host only places the pilot and stages the scene (`scene`, `dock`); the missions, scenes, catch and Journal are the real paths.
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/departure-catch');
const secrets = [], checks = createChecks(secrets), q = JSON.stringify;
const CARD = '#missionDock .mission-scene-card', TAB = '#portServices button[data-service^="scene:"]', CATCH = '#departureCatch';
let page, staging;
const text = (selector) => page.js(`document.querySelector(${q(selector)})?.innerText ?? null`);
const present = (selector) => page.js(`(()=>{const e=document.querySelector(${q(selector)});return !!e&&e.checkVisibility();})()`);
const docked = () => page.js(`!!globalThis.b5LastState?.pilots?.find(p=>p.account)?.docked`);
const catchOpen = () => page.js(`!!document.querySelector(${q(CATCH)})?.open`);
async function stage(missionId, node, title) {
  const answer = await staging.command('scene', {missionId, node});
  checks.check('staged ' + missionId + '/' + node, answer?.outcome?.ok === true && answer.outcome.result === node, q(answer?.outcome));
  checks.check('scene shows: ' + title, await page.waitFor(`(()=>{const c=document.querySelector(${q(CARD)});return !!c&&c.checkVisibility()&&c.textContent.includes(${q(title)});})()`, 20000));
}
try {
  page = await launchEdge({name: 'departure-catch', outDir, width: 1920, height: 1080});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/chapter-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control'), timeoutMs: 240000});
  secrets.push(...staging.secrets);
  checks.check('joined', await joinAsPilot(page, staging.url, 'Catch review'));

  // A. A scene with one answer: answered inside the catch.
  await stage('ch1-firing-line', 'charter', 'A governor split down the middle');
  checks.check('the pilot is docked at Babylon 5', await page.waitFor(`globalThis.b5LastState?.pilots?.find(p=>p.account)?.portId==='station'`, 10000));
  await page.waitFor(`document.querySelector('#portServices button').matches(${q(TAB)})`, 5000);
  await sleep(1000);
  await page.click('#undock');
  checks.check('the catch offers the one answer', await page.waitFor(`document.querySelector(${q(CATCH)})?.open&&/I.ll carry it/.test(document.querySelector(${q(CATCH)}).innerText)`, 5000), JSON.stringify(await page.js(`({open:document.querySelector(${q(CATCH)})?.open,docked:!!globalThis.b5LastState?.pilots?.find(p=>p.account)?.docked,port:globalThis.b5LastState?.pilots?.find(p=>p.account)?.portId,hidden:document.querySelector('#port').hidden,card:document.querySelector(${q(CARD)})?.innerText?.slice(0,60)})`)));
  checks.check('a single answer has no Open the scene', !/Open the scene/.test(await text(CATCH) ?? ''));
  await page.shot('04-catch-one-answer');
  await page.click(CATCH + ' .mission-actions button');
  checks.check('answering closes the catch', await page.waitFor(`!document.querySelector(${q(CATCH)})?.open`, 5000));
  checks.check('the answered view shows', await page.waitFor(`(document.querySelector('#missionDock .dock-done')?.checkVisibility()??false)&&!document.querySelector(${q(CARD)})`, 15000));
  await sleep(1000);
  checks.check('pilot stays docked', await docked() && await present('#port'));
  await page.click('#undock');
  checks.check('then departure leaves', await page.waitFor(`!globalThis.b5LastState?.pilots?.find(p=>p.account)?.docked`, 15000));
  // B. A scene with two answers.
  await stage('side-elder', 'passage', 'Three workers and a plant');
  checks.check('the scene has its own tab, selected', await present(TAB) && await page.js(`document.querySelector(${q(TAB)}).getAttribute('aria-pressed')==='true'`));
  checks.check('no catch while the pilot is still docked', !(await catchOpen()));
  await page.click('#undock');
  checks.check('departure catch opens', await page.waitFor(`!!document.querySelector(${q(CATCH)})?.open`, 5000));
  checks.check('still docked behind the catch', await docked());
  const modal = await text(CATCH);
  checks.check('catch names the speaker and a line', /Kessa Dorn/.test(modal ?? '') && /“/.test(modal ?? ''), modal);
  const buttons = await page.js(`[...document.querySelectorAll('${CATCH} button')].map(b=>b.innerText.trim())`);
  checks.check('catch offers Open the scene and Leave', buttons.some((b) => /^Open the scene/.test(b)) && buttons.some((b) => /^Leave · finish it later/.test(b)), JSON.stringify(buttons));
  await sleep(400);
  await page.shot('01-departure-catch');

  // Open the scene returns to it.
  await page.click(CATCH + ' .departure-catch-open');
  checks.check('Open the scene closes the catch and shows the scene', !(await catchOpen()) && await present(CARD));
  checks.check('still docked after Open', await docked());

  // Leave departs.
  await page.click('#undock');
  checks.check('the catch asks again', await page.waitFor(`!!document.querySelector(${q(CATCH)})?.open`, 5000));
  await page.click(CATCH + ' .departure-catch-later');
  checks.check('Leave departs', await page.waitFor(`!globalThis.b5LastState?.pilots?.find(p=>p.account)?.docked`, 15000));
  checks.check('catch closed and no scene tab in flight', !(await catchOpen()) && await page.waitFor(`!document.querySelector(${q(TAB)})`, 5000));

  // In flight: the Journal says who waits and where, Navigate works, the HUD says who waits.
  await page.click('#openStory');
  checks.check('journal opened', await page.waitFor(`document.querySelector('#campaignJournal').open`, 10000));
  const journal = await text('#journalPage');
  checks.check('journal names who is waiting and where', /Kessa Dorn is waiting for your answer at Cutter Anchorage/.test(journal ?? ''), journal?.slice(0, 400));
  checks.check('journal no longer says any helping pilot', !/Any helping pilot can answer/.test(journal ?? ''));
  await sleep(300);
  await page.shot('02-journal-waiting');
  checks.check('navigate button present', await page.click('#campaignJournal [data-mission-control$=":navigate"]'));
  await sleep(1200);
  const hud = await text('#assignment');
  checks.check('HUD says who is waiting', /Kessa Dorn is waiting/.test(hud ?? ''), hud);
  const waypoint = await page.js(`document.querySelector('#resumeObjective')?.innerText`);
  checks.check('HUD navigate button targets the berth', /Cutter Anchorage/i.test(waypoint ?? ''), waypoint);
  await page.shot('03-hud-waypoint');

  // A new visit: dock again, the scene tab and the catch return.
  await staging.command('dock', {systemId: 'wayfarer', siteId: 'wayfarer-port'});
  checks.check('docked again', await page.waitFor(`!!globalThis.b5LastState?.pilots?.find(p=>p.account)?.docked`, 20000));
  checks.check('the scene tab returns', await page.waitFor(`(()=>{const c=document.querySelector(${q(CARD)});return !!c&&c.checkVisibility()&&document.querySelector(${q(TAB)});})()`, 15000));
  await page.click('#undock');
  checks.check('catch returns on a new visit', await page.waitFor(`!!document.querySelector(${q(CATCH)})?.open`, 5000));

  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) {
  checks.check('script completed', false, String(error?.stack ?? error));
  try { await page?.shot('error'); } catch { /* the page never opened */ }
} finally {
  try { await staging?.stop(); }
  finally { if (page) await checks.finish(page, join(outDir, 'results.json')); else process.exitCode = 1; }
}
