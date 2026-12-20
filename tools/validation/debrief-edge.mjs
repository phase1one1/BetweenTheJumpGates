// Headless Edge: a failed escort ends the mission. In flight there is no hail card, no Try again button and no pause; the HUD says to land at the
// giver. Docked at Babylon 5 the debrief is on the dock screen, answering shows the result, and the Journal still offers Try again.
// Usage: node tools/validation/debrief-edge.mjs <port> [outDir]
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/debrief');
const secrets = [], checks = createChecks(secrets);
let page, staging;
try {
  page = await launchEdge({name: 'debrief', outDir, width: 1280, height: 720});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/debrief-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  checks.check('joined', await joinAsPilot(page, staging.url, 'Debrief review'));
  const staged = await staging.command('stage', {});
  checks.check('staged at transportLost, airborne', JSON.stringify(staged).includes('transportLost'), JSON.stringify(staged));
  await sleep(4000);
  const hudText = () => page.js(`(document.querySelector('#dispatch')?.textContent||'')`);
  const hudOk = await page.waitFor(`/waiting for your answer/.test(document.querySelector('#dispatch')?.textContent||'')`, 20000);
  checks.check('HUD says the giver is waiting (land at the berth)', hudOk, String(await hudText()));
  checks.check('no hail card in flight', await page.js(`(()=>{const h=document.querySelector('.mission-hail');return !h||h.hidden||!h.querySelector('button');})()`));
  checks.check('no retry button in flight', await page.js(`!document.querySelector('[data-mission-control$=":retry"]')`));
  checks.check('flight not paused by a modal', await page.js(`!document.querySelector('dialog:modal')`));
  await page.shot('01-flight-no-card');
  await staging.command('dock', {});
  const card = await page.waitFor(`!!document.querySelector('#missionDock .mission-scene-card')`, 20000);
  checks.check('debrief card on the dock screen', card);
  checks.check('no retry button on the dock card', await page.js(`!document.querySelector('#missionDock [data-mission-control$=":retry"]')`));
  checks.check('the debrief points to the Journal retry', await page.js(`/Try again from the Journal \\(N\\) before you answer/.test(document.querySelector('#missionDock .mission-scene-hint')?.textContent||'')`));
  await sleep(800);
  await page.shot('02-dock-debrief');
  await page.click('#openStory');
  const retry = await page.waitFor(`/Try again from/.test(document.querySelector('#campaignJournal')?.textContent||'')`, 15000);
  checks.check('Journal still shows Try again from ...', retry);
  await page.shot('04-journal-retry');
  await page.js(`document.querySelector('#campaignJournal')?.close()`);
  await sleep(500);
  const answered = await page.js(`(()=>{const b=document.querySelector('#missionDock .mission-scene-card button');if(!b)return false;b.click();return true;})()`);
  checks.check('answered the debrief', answered);
  const shown = await page.waitFor(`!!document.querySelector('#missionResult[open]')||!!document.querySelector('.mission-aftermath:not([hidden])')`, 20000);
  checks.check('result or aftermath shows while docked', shown);
  await sleep(800);
  await page.shot('03-result-docked');
} finally {
  await staging?.stop?.();
  await checks.finish(page, 'results.json');
}
