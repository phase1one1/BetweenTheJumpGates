// Headless Edge, mission design plan P2 (E4, E5, E6), on the real shipped missions through the chapter staging host (chapter-host.mjs):
// the Journal's lead, the social approach, accepting, flying, docking, and a scene that opens by itself on the landing screen.
//   1. The walk-up: side-kindness is offered with approach 'bar' (Edda Pell, New Harbor Exchange, 2259). The card says she walks up, the
//      resident is marked "wants a word", Not now is offered, Listen opens her offer. Nothing is accepted.
//   2. ch1-firing-line is offered with approach 'person' (Mara Venn, Zocalo, Babylon 5, 2258). The Journal's lead names the place and not the
//      mission and lists no offers; the bar tab says someone wants a word; her offer carries its opening scene, so Accept is that scene's
//      one answer and no second prompt appears. The pilot leaves, flies to New Harbor with the bot, docks, and the 'report' scene opens by
//      itself in its own selected tab (docked story scenes, 2026-12-19) with the Journal never opened.
// Usage: node tools/validation/mission-scene-edge.mjs <port> [outDir]      (port from your assigned range; default outDir .tmp/mission-p2)
// The staging host only moves the pilot and stages earlier chapters; every mission, offer and scene is the shipped content.
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {BOT_HOOK, botInput, botOn, flyTo} from './lib/bot.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/mission-p2');
const secrets = [], checks = createChecks(secrets), q = JSON.stringify;
const CARD = '#missionDock .mission-scene-card', TAB = '#portServices button[data-service^="scene:"]';
let page, staging;
const text = (selector) => page.js(`document.querySelector(${q(selector)})?.innerText ?? null`);
const present = (selector) => page.js(`(()=>{const e=document.querySelector(${q(selector)});return !!e&&e.checkVisibility();})()`);
const journalOpen = () => page.js(`document.querySelector('#campaignJournal').open`);
const dockedNow = () => page.js(`!!globalThis.b5LastState?.pilots?.find(p=>p.account)?.docked`);
try {
  page = await launchEdge({name: 'mission-scene', outDir, height: 1000, hooks: [BOT_HOOK]});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/chapter-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control'), timeoutMs: 240000});
  secrets.push(...staging.secrets);
  checks.check('joined', await joinAsPilot(page, staging.url, 'Scene review'));

  // 1. A bar offer walks up to the pilot (side-kindness needs 2.2 resolved and the year 2259).
  await staging.command('chapter', {resolved: ['ch2-geometry'], year: 2259});
  await staging.command('dock', {systemId: 'new_harbor', siteId: 'harbor'});
  checks.check('docked at New Harbor Exchange', await page.waitFor(`!!globalThis.b5LastState?.pilots?.find(p=>p.account)?.docked&&!!document.querySelector('#portServices button[data-service="bar"]')`, 20000));
  await page.click('#portServices button[data-service="bar"]');
  checks.check('approach card appears', await page.waitForSelector('.social-approach:not([hidden])', 15000, {visible: true}));
  checks.check('approach card names the person', /Edda Pell walks up to you/.test(await text('.social-approach') ?? ''), await text('.social-approach'));
  checks.check('resident marked wants a word', await page.js(`[...document.querySelectorAll('.social-roster button.wants-word')].some(b=>/Edda Pell/.test(b.innerText))`));
  checks.check('Not now is offered', await present('[data-venue-control="not-now"]'));
  await page.click('[data-venue-control="listen"]');
  checks.check('Listen opens her offer in the conversation', await page.waitForSelector('.social-offers .mission-offer', 10000, {visible: true}));
  checks.check('offer names no issuer line', !(await present('.social-offers .mission-contact')));
  await page.js(`document.querySelector('#portScroll').scrollTop=0`);
  await sleep(400);
  await page.shot('01-walk-up-and-offer');

  // 2. A person offer: the lead, the roster mark, the opening scene as the one answer.
  await staging.command('chapter', {year: 2258});
  await staging.command('dock', {systemId: 'epsilon', siteId: 'station'});
  checks.check('docked at Babylon 5', await page.waitFor(`!!globalThis.b5LastState?.pilots?.find(p=>p.account)?.docked&&document.querySelector('#port').dataset.view==='news'`, 20000));
  await page.click('#openStory');
  checks.check('journal opened', await page.waitForSelector('.mission-lead', 10000, {visible: true}));
  const journal = await text('#journalPage');
  checks.check('lead names the place', /Someone in the Red Sector at Babylon 5 wants a word\./.test(journal ?? ''), journal?.slice(0, 200));
  checks.check('lead does not name a mission', !/Firing Line|Midnight|governor|Mara/i.test(await text('.mission-lead') ?? ''), await text('.mission-lead'));
  checks.check('journal lists no offers', !(await present('#journalPage .mission-offer')) && !/Accept and track/.test(journal ?? ''));
  await page.shot('02-journal-lead');
  await page.js(`document.querySelector('#campaignJournal').close()`);
  checks.check('no Mission computer tab', !await page.js(`[...document.querySelectorAll('#portServices button')].some(b=>/Mission computer/i.test(b.innerText))`));
  const tabText = await page.js(`[...document.querySelectorAll('#portServices button')].find(b=>b.dataset.service==='bar')?.innerText`);
  checks.check('bar tab says someone wants a word', /wants a word/i.test(tabText ?? ''), tabText);
  checks.check('no scene tab before the offer is accepted', !(await present(TAB)));
  await page.click('#portServices button[data-service="bar"]');
  checks.check('Mara Venn is marked as wanting a word', await page.waitFor(`[...document.querySelectorAll('.social-roster button.wants-word')].some(b=>/Mara Venn/.test(b.innerText))`, 15000));
  await page.js(`[...document.querySelectorAll('.social-roster button.wants-word')].find(b=>/Mara Venn/.test(b.innerText))?.click()`);
  checks.check('her offer opens in the conversation', await page.waitForSelector('.social-offers .mission-offer', 10000, {visible: true}));
  checks.check('the offer carries its opening scene', await present('.social-offers .mission-opening') && /loader governor/i.test(await text('.social-offers .mission-opening') ?? ''));
  await page.js(`document.querySelector('#portScroll').scrollTop=0`);
  await sleep(400);
  await page.shot('03-person-offer-with-opening');
  const accept = '[data-mission-control$=":accept:ch1-firing-line"]';
  checks.check('Accept is the opening scene\'s one answer', /I.ll carry it/.test(await text(accept) ?? ''), await text(accept));
  checks.check('accepted in the venue', await page.click(accept));
  checks.check('the run is active at its next step', await page.waitFor(`document.querySelector('#portServices')&&!document.querySelector('.social-offers .mission-offer')`, 15000));
  await sleep(1000);
  checks.check('no second prompt: no scene card, no scene tab, no catch', !(await present(CARD)) && !(await present(TAB)) && !(await page.js(`!!document.querySelector('#departureCatch')?.open`)));
  checks.check('journal stayed closed', !(await journalOpen()));

  // Leave, fly to New Harbor, dock: the report scene opens by itself, in its own selected tab.
  await page.click('#undock');
  checks.check('departed without a catch', await page.waitFor(`document.querySelector('#port').hidden`, 15000));
  await staging.command('near', {systemId: 'new_harbor', siteId: 'harbor', range: 1500});
  await sleep(1500);
  checks.check('flew to the harbor', await flyTo(page, (state) => state.sites.find((site) => site.id === 'harbor'), 120000));
  checks.check('journal still closed in flight', !(await journalOpen()));
  // The docking request is an interact input. The bot's input sequence is ahead of the page's own, so send it through the bot.
  await botInput(page, {interact: true});
  checks.check('docked at the harbor', await page.waitFor(`!!globalThis.b5LastState?.pilots?.find(p=>p.account)?.docked`, 30000));
  await botOn(page, false);
  checks.check('the report scene opens on docking', await page.waitFor(`(()=>{const c=document.querySelector(${q(CARD)});return !!c&&c.checkVisibility()&&c.dataset.scene;})()`, 20000), await page.js(`document.querySelector('#missionDock')?.innerText?.slice(0,200)`));
  checks.check('it has its own tab, first and selected', await page.js(`(()=>{const b=document.querySelector('#portServices button');return b.matches(${q(TAB)})&&b.getAttribute('aria-pressed')==='true';})()`), await page.js(`document.querySelector('#portServices').innerText`));
  checks.check('journal never opened for it', !(await journalOpen()));
  const harbor = await page.js(`[...document.querySelectorAll(${q(CARD + ' [data-mission-control]')})].map(b=>b.dataset.missionControl)`);
  checks.check('harbor scene offers truth, company and casting', ['truth', 'company', 'casting'].every((id) => harbor.some((control) => control.endsWith(':choice:' + id))), JSON.stringify(harbor));
  checks.check('casting is locked and says what it needs', /Vega Drillworks/.test(await text('#missionDock .dock-answer.locked') ?? ''), await text('#missionDock .dock-answer.locked'));
  await page.js(`document.querySelector('#portScroll').scrollTop=0`);
  await sleep(400);
  await page.shot('04-scene-on-docking');
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) {
  checks.check('script completed', false, String(error?.stack ?? error));
  try { await page?.shot('error'); } catch { /* the page never opened */ }
} finally {
  try { await staging?.stop(); }
  finally { if (page) await checks.finish(page, join(outDir, 'results.json')); else process.exitCode = 1; }
}
