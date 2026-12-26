// Headless Edge check of the real gossip cases (content/systems/word/cases) at 1280x720: each in the Word tab with its clues and picks, the
// answer card of a case that is told to a person, and the private road on the star chart.
// Usage: node tools/validation/cases-real-edge.mjs <port> [outDir]
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {BOT_HOOK} from './lib/bot.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
import {chapterSteps} from './lib/chapter.mjs';
import {wordSteps} from './lib/word.mjs';
import {cases as venueCases} from '../../content/systems/word/cases/index.mjs';
import {whereIs} from '../../packages/sim/venue-word-where.mjs';

const port = Number(process.argv[2]);
if (!port) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/cases-real');
const secrets = [], checks = createChecks(secrets), {check} = checks, q = JSON.stringify;
let page, staging;
try {
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/cases-real-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control'), timeoutMs: 240000});
  secrets.push(...staging.secrets);
  page = await launchEdge({name: 'cases-real', outDir, width: 1280, height: 720, hooks: [BOT_HOOK]});
  const c = chapterSteps(page, staging, checks), word = wordSteps(page, c, checks);
  check('joined', await joinAsPilot(page, staging.url, 'Casebook'));
  const see = text => page.waitFor(`document.querySelector('#journalPage')?.innerText.includes(${q(text)})`, 8000);
  for (const entry of venueCases) {
    await staging.command('hold', {id: entry.id});
    await c.dock('epsilon', 'station');
    await page.js(`document.querySelector('.social-close')?.click()`);
    await page.click('#openStory');
    await page.waitFor(`(()=>{const t=document.querySelector('[data-journal-tab="word"]');return !!t&&!t.hidden;})()`, 8000);
    await page.js(`document.querySelector('[data-journal-tab="word"]').click()`);
    check(entry.id + ': question shown', await see(entry.question));
    await sleep(500);
    check(entry.id + ': nothing runs off the page', await page.js(`(()=>{const p=document.querySelector('#journalPage');return p.scrollWidth<=p.clientWidth+1;})()`));
    await page.shot(entry.id + '-1');
    await page.js(`(()=>{const p=document.querySelector('#journalPage');[p,...p.querySelectorAll('*')].forEach(e=>{e.scrollTop=e.scrollHeight;});p.lastElementChild?.scrollIntoView({block:'end'});})()`);
    await sleep(300);
    await page.shot(entry.id + '-2');
    if (await page.js(`(()=>{const n=document.querySelector('#journalPage .word-held');n?.scrollIntoView({block:'center'});return !!n;})()`)) {await sleep(300); await page.shot(entry.id + '-news');}
    await page.js(`document.querySelector('#campaignJournal')?.close()`);
    const to = entry.answer.to && whereIs(entry.answer.to, entry.years[0]);
    if (to?.systemId && to?.portId) {
      await c.dock(to.systemId, to.portId);
      await word.bar();
      await word.talk(entry.answer.to);
      check(entry.id + ': the person has the answer card', await page.waitForSelector('.social-case .case-answer', 8000, {visible: true}));
      await page.shot(entry.id + '-3-person');
    }
  }
  await staging.command('road', {from: 'farpoint_relay', to: 'luminous_reach'});
  await c.dock('farpoint_relay', 'farpoint_relay-port');
  await sleep(1500);
  await page.js(`document.querySelector('.social-close')?.click()`);
  await page.tap('KeyM');
  await sleep(2000);
  await page.shot('chart-road');
  // The chart draws the road as a plain line, Procyon to Sigma Draconis: look at the picture.
  check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) {
  check('script ran to the end', false, String(error?.stack ?? error));
  try { await page?.shot('error'); } catch {}
} finally {
  await page?.close();
  staging?.stop();
}
await checks.finish(null, join(outDir, 'results.json'));
