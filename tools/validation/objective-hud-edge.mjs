// Headless Edge: 2.1 convoy node shows the countdown, the two-line checklist and "Objective: Disable" on the scout; ticks when the scout is disabled;
// the countdown warns under a minute. Usage: node tools/validation/objective-hud-edge.mjs <port> [outDir]   (desktop 1280x720)
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/objective-hud');
const secrets = [], checks = createChecks(secrets);
let page, staging;
const text = (selector) => page.js(`document.querySelector(${JSON.stringify(selector)})?.innerText ?? null`);
try {
  page = await launchEdge({name: 'objective-hud', outDir, width: 1280, height: 720});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/objective-hud-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control'), timeoutMs: 120000});
  secrets.push(...staging.secrets);
  checks.check('joined', await joinAsPilot(page, staging.url, 'Objective HUD'));
  const staged = await staging.command('stage', {});
  checks.check('staged at convoy', JSON.stringify(staged).includes('convoy'), JSON.stringify(staged));
  await sleep(2500);
  checks.check('countdown shown', await page.waitFor(`!document.querySelector('#missionClock')?.hidden && /Time left/.test(document.querySelector('#missionClock').innerText)`, 20000), await text('#missionClock'));
  const lines = await page.js(`JSON.stringify([...document.querySelectorAll('#missionChecklist li')].map(li=>li.dataset.done+':'+li.innerText))`);
  checks.check('two checklist lines', JSON.parse(lines ?? '[]').length === 2, lines);
  // Select the scout so its label shows (Tab cycles contacts); the role cue shows the tag either way.
  await page.shot('01-countdown-checklist-tag');
  const tag = await page.js(`JSON.stringify([...document.querySelectorAll('#hud [data-role]')].map(el=>el.innerText).filter(Boolean))`);
  checks.check('an Objective: Disable tag is on screen', /Objective: Disable/.test(tag ?? ''), tag);
  await staging.command('disable', {});
  await sleep(2500);
  await page.shot('02-scout-disabled');
  const after = await page.js(`JSON.stringify([...document.querySelectorAll('#missionChecklist li')].map(li=>li.dataset.done))`);
  const tag2 = await page.js(`JSON.stringify([...document.querySelectorAll('#hud [data-role]')].map(el=>el.innerText).filter(Boolean))`);
  checks.check('scout line ticked', after === '["false","true"]', after);
  checks.check('tag reads Disabled', /Disabled ✓/.test(tag2 ?? ''), tag2);
  await staging.command('clock', {left: 45});
  await sleep(2500);
  await page.shot('03-warning-clock');
  checks.check('warning style', await page.js(`document.querySelector('#missionClock').dataset.warning`) === 'true', await text('#missionClock'));
} finally {
  await staging?.stop?.();
  await checks.finish(page, 'results.json');
}
