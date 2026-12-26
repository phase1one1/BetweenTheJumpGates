// Headless Edge check of what the flight panel and the Journal's Campaign tab say (spec 11, guidance) at 1280x720, in real missions:
// 5.0 ends, the tab names the next contact and tells the story so far, then the first steps of 5.1.
// Usage: node tools/validation/guidance-edge.mjs <port> [outDir]
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {BOT_HOOK} from './lib/bot.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
import {chapterSteps} from './lib/chapter.mjs';

const port = Number(process.argv[2]);
if (!port) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/guidance');
const secrets = [], checks = createChecks(secrets), {check} = checks, q = JSON.stringify;
let page, staging;
try {
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/chapter-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control'), timeoutMs: 240000});
  secrets.push(...staging.secrets);
  page = await launchEdge({name: 'guidance', outDir, width: 1280, height: 720, hooks: [BOT_HOOK]});
  const c = chapterSteps(page, staging, checks);
  check('joined', await joinAsPilot(page, staging.url, 'Guidance'));
  await c.stage('chapter', {resolved: ['ch4-endgame'], year: 2261});

  const panel = async (label, ...texts) => {
    const seen = await page.waitFor(`(()=>{const t=document.querySelector('#assignment')?.innerText??'';return ${q(texts)}.every(x=>t.includes(x));})()`, 15000);
    check(label, seen, await c.text('#assignment'));
    const clipped = await page.js(`['#dispatch','#dispatchStep','#objective'].filter(s=>{const e=document.querySelector(s);return e&&e.scrollWidth>e.clientWidth+1;})`);
    check(label + ': nothing clipped', clipped.length === 0, clipped.join());
  };
  const campaign = async (label, shot, ...texts) => {
    await page.click('#openStory');
    await page.waitForSelector('#campaignJournal[open]', 8000);
    await page.js(`document.querySelector('[data-journal-tab="campaign"]').click()`);
    const seen = await page.waitFor(`(()=>{const t=document.querySelector('#journalPage')?.innerText??'';return ${q(texts)}.every(x=>t.includes(x));})()`, 8000);
    check(label, seen, (await c.text('#journalPage'))?.slice(0, 900));
    await sleep(400);
    await page.shot(shot);
    await page.js(`document.querySelector('#campaignJournal').close()`);
    await sleep(300);
  };
  const depart = async () => {
    await page.clickText('Request departure');
    check('in flight', await page.waitFor(`globalThis.b5LastState?.pilots?.find(p=>p.account)?.docked===false`, 20000));
    await sleep(2500);
  };

  await c.stage('scene', {missionId: 'ch5-cheap-seats', node: 'mess'});
  await c.choose('done');
  await c.result('5.0');
  await c.closeResult();
  await campaign('after 5.0: the story so far, and the next contact by name', '01-campaign-after-a-mission', 'The story so far', '5.0 · The Cheap Seats', 'Mara Venn, Red Sector at Babylon 5', 'Bring a crate of food from Mokafa', 'Navigate to Babylon 5');

  await c.stage('scene', {missionId: 'ch5-tragedy', node: 'terms'});
  await c.choose('take');
  await depart();
  await panel('the panel says what to do', 'Food from Mokafa', 'Fly to Mokafa, one jump away, and dock at Mokafa Station');
  await page.shot('02-flight-panel');
  await campaign('the Campaign tab: instruction, reason and a button that names the berth', '03-campaign-in-a-mission', 'The story so far', 'Fly to Mokafa, one jump away', 'A crate of food is waiting at the receiving berth.', 'Navigate to Mokafa Station');

  await c.dock('copper_exchange', 'copper_exchange-port');
  await c.choose('depart');
  await depart();
  await panel('the next step', 'Onions · Epsilon', 'Keep 500 m away from the Black Omega fighters.');
  await campaign('the Campaign tab: what just happened', '04-campaign-second-step', 'What just happened', 'Done: Fly to Mokafa', 'Navigate to Babylon 5');

  await c.dock('epsilon', 'station');
  await c.stage('near', {systemId: 'epsilon', siteId: 'station', range: 3000});
  await panel('a scene that waits at a berth still calls the pilot there', 'Land at Epsilon · Babylon 5 to continue.');
  await page.shot('05-flight-panel-scene-waits');
  check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) {
  check('script ran to the end', false, String(error?.stack ?? error));
  try { await page?.shot('error'); } catch {}
} finally {
  try { await staging?.stop(); }
  finally {
    if (page) await checks.finish(page, join(outDir, 'results.json'));
    else process.exitCode = 1;
  }
}
