// Two headless Edge pilots: A replays a mission from the Journal, B follows into the same replay, sees A and the mission, then leaves.
// Usage: node tools/validation/coop-replay-edge.mjs <port> <outDir>
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const port = Number(process.argv[2]);
const outDir = resolve(process.argv[3] ?? '.tmp/coop-replay');
if (!port) throw new Error('Pass a port.');
const secrets = [], checks = createChecks(secrets);
let a, b, staging;
const text = (p) => p.js(`document.body.innerText`);
try {
  a = await launchEdge({name: 'apollo', outDir, height: 720, width: 1280});
  b = await launchEdge({name: 'friend', outDir, height: 720, width: 1280});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/coop-replay-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  checks.check('A joined', await joinAsPilot(a, staging.url, 'Apollo', {settleMs: 2500}));
  checks.check('B joined', await joinAsPilot(b, staging.url, 'Friend', {settleMs: 2500}));
  await staging.command('fixture'); await sleep(2500);
  await a.js(`document.querySelector('#openStory').click()`); await sleep(800);
  await a.js(`(document.querySelector('[data-journal-tab="campaign"]')||{click(){}}).click()`); await sleep(1200);
  await a.shot('01-apollo-journal-completed');
  const clicked = await a.js(`(()=>{const x=document.querySelector('[data-mission-control="replay:coop-fixture"]');if(!x)return 'missing';x.click();return 'clicked';})()`);
  checks.check('A pressed Replay Mission', clicked === 'clicked', clicked);
  // Watch Friend's screen for the transient follow notice while the replay opens.
  let notice = '';
  for (let i = 0; i < 40 && !notice; i++) { await sleep(250); const t = await text(b); if (/Following Apollo into a replay/.test(t)) { notice = t; await b.shot('02a-friend-follow-notice'); } }
  await sleep(2000);
  const where = await staging.command('where');
  console.log('where', JSON.stringify(where.outcome));
  // The replay starts docked, with the port desk open: undock both to reach the flight view and its mission card.
  for (const p of [a, b]) { await p.js(`[...document.querySelectorAll('button')].find(x=>/Request departure/.test(x.textContent))?.click()`); }
  await sleep(2500);
  // Apollo takes the mission's open scene choice, then both undock.
  await a.js(`[...document.querySelectorAll('button')].find(x=>/I.ll carry it/.test(x.textContent)&&x.offsetParent)?.click()`);
  await sleep(2500);
  for (const p of [a, b]) { await p.js(`[...document.querySelectorAll('dialog[open] button')].find(x=>/Leave|Close|Continue|Okay|Got it/.test(x.textContent))?.click();[...document.querySelectorAll('button')].find(x=>/Request departure/.test(x.textContent)&&x.offsetParent)?.click()`); }
  await sleep(3500);
  notice = await b.js(`document.querySelector('#replayFollowNotice')?.textContent||''`);
  await b.shot('02-friend-following');
  await a.shot('02-apollo-in-replay');
  // The follow notice is a comms line: read it in the Comms log, and Apollo's name from the Journal's enrolled pilots.
  await b.js(`[...document.querySelectorAll('button')].find(x=>/Comms log/.test(x.textContent))?.click()`); await sleep(800);
  await b.shot('02b-friend-comms-log');
  const commsText = await text(b);
  await b.js(`document.querySelector('dialog[open] .close, dialog[open] button[aria-label^="Close"]')?.click()`); await sleep(400);
  await b.js(`document.querySelector('#openStory').click()`); await sleep(800);
  await b.js(`(document.querySelector('[data-journal-tab="campaign"]')||{click(){}}).click()`); await sleep(1000);
  await b.shot('02c-friend-journal-enrolled');
  const journalText = await text(b);
  await b.js(`document.querySelector('dialog[open] .close')?.click()`); await sleep(400);
  const bText = await text(b), aText = await text(a);
  checks.check('B sees the follow notice', /Following .+ into a replay of/.test(notice), notice);
  checks.check('B has a Leave replay button', /Leave replay/.test(bText));
  checks.check('B flies with a second pilot on the mission (HUD shows 2 pilots)', /2 pilots/.test(bText), '');
  checks.check('A has a Leave replay button', /Leave replay/.test(aText));
  await b.js(`(document.querySelector('[data-mission-control="replay:leave"]')||{click(){}}).click()`); await sleep(3500);
  await b.shot('03-friend-returned');
  const bAfter = await text(b);
  checks.check('B is back in the shared world (no Leave replay)', !/Leave replay/.test(bAfter));
  const aStill = await text(a);
  checks.check('A stays in the replay', /Leave replay/.test(aStill));
  await a.shot('04-apollo-still-replaying');
} catch (error) {
  checks.check('script ran to the end', false, error.stack);
} finally {
  try { await b?.close(); } catch {}
  await staging?.stop();
}
await checks.finish(a, 'results.json');
