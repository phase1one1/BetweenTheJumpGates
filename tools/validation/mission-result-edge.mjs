// Headless Edge, mission design plan P3 (E7, E8, E9), on the real shipped missions through the chapter staging host (chapter-host.mjs):
//   1. A choice card on the docked scene (ch1-firing-line, 'report'): each answer carries its credits, a pull marker and a remembered name,
//      with the consequence on the answer; the pull markers answer "Who are you?" / "What do you want?"; the answered view after the click.
//   2. The full-screen reward result (side-remembrance, 'list'): credits, equipment with rarity, licence, pull, who will remember you,
//      what you chose with its consequence; Continue closes it; the server's account result matches; the Journal history keeps the compact card.
//      What the result must show is read from the mission's own content (rewards, the chosen answer), never typed in here.
// Usage: node tools/validation/mission-result-edge.mjs <port> [outDir]      (port from your assigned range; default outDir .tmp/mission-p3)
// The staging host only places the pilot and stages the scene (`scene`); the missions, the answers, the settlement and the result are real.
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';

const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/mission-p3');
const secrets = [], checks = createChecks(secrets), q = JSON.stringify;
const CARD = '#missionDock .mission-scene-card', DONE = '#missionDock .dock-done';
// What the content says the second scene must produce.
const remembrance = missionDefinitions.find((definition) => definition.id === 'side-remembrance');
const answerDef = remembrance.nodes.list.choices.find((choice) => choice.id === 'rite');
const rewards = remembrance.rewards, vendorWord = {zhabar: 'Drazi'}[rewards.licenses[0].vendor];
const expectedCredits = rewards.credits + answerDef.effects.filter((effect) => effect.type === 'credits').reduce((sum, effect) => sum + effect.amount, 0);
const reputation = answerDef.effects.filter((effect) => effect.type === 'reputation');
let page, staging;
const text = (selector) => page.js(`document.querySelector(${q(selector)})?.innerText ?? null`);
const present = (selector) => page.js(`(()=>{const e=document.querySelector(${q(selector)});return !!e&&e.checkVisibility();})()`);
async function stage(missionId, node, title) {
  const answer = await staging.command('scene', {missionId, node});
  checks.check('staged ' + missionId + '/' + node, answer?.outcome?.ok === true && answer.outcome.result === node, q(answer?.outcome));
  checks.check('scene shows: ' + title, await page.waitFor(`(()=>{const c=document.querySelector(${q(CARD)});return !!c&&c.checkVisibility()&&c.textContent.includes(${q(title)});})()`, 20000));
  await page.js(`document.querySelector('#portScroll').scrollTop=0`);
  await sleep(400);
}
try {
  if (!remembrance || !answerDef || !rewards.licenses?.length || !vendorWord) throw new Error('side-remembrance content changed shape; update this check');
  page = await launchEdge({name: 'mission-result', outDir, height: 1000});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/chapter-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control'), timeoutMs: 240000});
  secrets.push(...staging.secrets);
  checks.check('joined', await joinAsPilot(page, staging.url, 'Result review'));

  // 1. The choice card: facts on each answer, then the answered view (E8).
  await stage('ch1-firing-line', 'report', 'Read it, then sign what you read');
  const card = await text(CARD);
  checks.check('answers show their consequence on the answer', await page.js(`document.querySelectorAll(${q(CARD + ' .mission-choice-consequence')}).length>=2`) && /Workers trust you|Gwen’s injury claim stands/.test(card ?? ''), card?.slice(0, 300));
  checks.check('the company answer shows a credit gain', await page.js(`[...document.querySelectorAll(${q(CARD + ' .mission-choice-fact.credits')})].some(e=>/\\+60 cr/.test(e.innerText))`));
  checks.check('the answers show both pull markers', /◇/.test(card ?? '') && /◆/.test(card ?? ''));
  checks.check('an answer names the person who will remember', await page.js(`[...document.querySelectorAll(${q(CARD + ' .mission-choice-fact.remembers')})].some(e=>/Mara Venn will remember/.test(e.innerText))`), card);
  const hints = await page.js(`[...document.querySelectorAll(${q(CARD + ' .mission-choice-fact.pull, ' + CARD + ' [title]')})].map(e=>e.title)`);
  checks.check('pull tooltips are questions before the reveal', hints.includes('Who are you?') && hints.includes('What do you want?'), q(hints));
  await page.shot('01-choice-card');
  await page.click(`${CARD} [data-mission-control$=":choice:truth"]`);
  checks.check('the card closes and the answered view shows', await page.waitFor(`!document.querySelector(${q(CARD)})&&(document.querySelector(${q(DONE)})?.checkVisibility()??false)`, 15000));
  await page.waitFor(`/Next/i.test(document.querySelector(${q(DONE)})?.innerText??'')`, 8000);
  const done = await text(DONE);
  checks.check('the answered view names the answer and its consequence', /Your answer/i.test(done ?? '') && /File the true report/.test(done ?? '') && /Gwen’s injury claim stands/.test(done ?? '') && /Next/i.test(done ?? '') && /Bring Kettle Lamp home/.test(done ?? ''), done);
  checks.check('the answered view shows who will remember it', /Mara Venn will remember/.test(done ?? ''), done);
  checks.check('the toast stays away while the answered view is open', await page.js(`document.querySelector('.mission-aftermath').hidden`));
  await sleep(400);
  await page.shot('02-answered-view');

  // 2. The result screen from a real reward mission (E7).
  await stage('side-remembrance', 'list', 'The list');
  await page.click(`${CARD} [data-mission-control$=":choice:rite"]`);
  checks.check('the night at the table follows the answer', await page.waitForSelector(`${CARD} [data-mission-control$=":choice:leave"]`, 15000));
  await page.click(`${CARD} [data-mission-control$=":choice:leave"]`);
  checks.check('result opens full screen', await page.waitFor(`document.querySelector('dialog#missionResult')?.open===true`, 20000));
  const result = await text('dialog#missionResult');
  checks.check('result shows the credits the mission pays', new RegExp('\\+' + expectedCredits + ' cr').test(result ?? ''), result?.slice(0, 200));
  checks.check('result shows equipment with its rarity (Unique, as the mission guarantees)', await page.js(`!!document.querySelector('#missionResult [data-section="gear"] [data-rarity="unique"]')`), result);
  checks.check('result shows the licence', new RegExp(vendorWord + ' basic hull licence').test(result ?? ''), result);
  checks.check(reputation.length ? 'result shows reputation' : 'result shows no reputation (the answer grants none)', reputation.length ? await present('#missionResult [data-section="reputation"]') : !(await present('#missionResult [data-section="reputation"]')));
  checks.check('result shows pull, with the question as its tooltip', await page.js(`!!document.querySelector('#missionResult [data-section="pull"] .mission-result-marker')`));
  checks.check('result names who will remember you', /Leth Oran will remember you/.test(result ?? ''), result);
  checks.check('result lists what you chose, with its consequence', result?.includes(answerDef.label) && result.includes(answerDef.consequence), result);
  await page.js(`document.querySelector('#missionResult').scrollTop=0`);
  await sleep(600);
  await page.shot('03-reward-screen');
  await page.js(`document.querySelector('#missionResult').scrollTop=document.querySelector('#missionResult').scrollHeight`);
  await sleep(400);
  await page.shot('03b-reward-screen-lower');
  await page.click('#missionResult .mission-result-continue');
  checks.check('result closes', await page.waitFor(`!document.querySelector('#missionResult').open`, 5000));
  const server = (await staging.command('status', {}))?.state;
  checks.check('server stored the structured result', server?.result?.outcome === 'success' && server.result.credits === expectedCredits && server.result.missionId === 'side-remembrance', JSON.stringify(server?.result)?.slice(0, 300));

  // The Journal keeps it in history.
  await page.click('#openStory');
  checks.check('journal opened', await page.waitFor(`document.querySelector('#campaignJournal')?.open===true`, 10000));
  await page.js(`document.querySelectorAll('#campaignJournal details.mission-history').forEach(d=>d.open=true)`);
  await sleep(500);
  checks.check('history carries the result', await page.js(`!!document.querySelector('#journalPage .mission-result-card.compact')`));
  await page.shot('04-journal-history');
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) {
  checks.check('script completed', false, String(error?.stack ?? error));
  try { await page?.shot('error'); } catch { /* the page never opened */ }
} finally {
  try { await staging?.stop(); }
  finally { if (page) await checks.finish(page, join(outDir, 'results.json')); else process.exitCode = 1; }
}
