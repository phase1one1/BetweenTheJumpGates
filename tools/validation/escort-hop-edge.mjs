// Headless Edge: a two-jump escort contract (owner 2026-12-03: "the freighter just sat here after jumping to New Harbor"). At each gate the
// HUD jump button must name the system the freighter is bound for, and pressing it must take the freighter through. Desktop 1280x720.
// Usage: node tools/validation/escort-hop-edge.mjs <port> [outDir]      (port from your assigned range; default outDir .tmp/escort-hop)
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/escort-hop');
const secrets = [], checks = createChecks(secrets);
let page, staging;
const hud = () => page.js(`JSON.stringify({route:document.querySelector('#routeChoice')?.value??null,button:document.querySelector('#dock')?.hidden?null:document.querySelector('#dock')?.textContent??null,
  disabled:!!document.querySelector('#dock')?.disabled,jumpTo:globalThis.b5LastState?.missionSystem?.active?.jumpTo??null,node:globalThis.b5LastState?.missionSystem?.active?.nodeTitle??null})`).then(JSON.parse);
const status = async () => (await staging.command('status'))?.outcome?.result;
async function hop(label, from, to, nextNode) {
  await staging.command('toGate');
  const ready = await page.waitFor(`document.querySelector('#routeChoice')?.value===${JSON.stringify(to)} && !document.querySelector('#dock')?.hidden && !document.querySelector('#dock')?.disabled`, 20000);
  const before = await hud();
  checks.check(label + ': the jump route is the next stop, not the way back', ready && before.route === to, JSON.stringify(before));
  checks.check(label + ': the projection names the next stop', before.jumpTo === to, JSON.stringify(before));
  await sleep(1500);
  await page.shot(label.replace(/\W+/g, '-') + '-at-gate');
  await page.click('#dock');
  let s;
  for (let i = 0; i < 90; i++) { await sleep(1000); s = await status(); if (s?.node === nextNode && s.pilotSystem === to) break; }
  checks.check(label + ': the freighter went through with the pilot', s?.node === nextNode && s.wardSystem === to && s.pilotSystem === to, JSON.stringify(s));
}
try {
  page = await launchEdge({name: 'escort-hop', outDir, width: 1280, height: 720});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/escort-hop-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  checks.check('joined', await joinAsPilot(page, staging.url, 'Escort hop'));
  const accepted = (await staging.command('accept', {year: 2259}))?.outcome?.result;
  checks.check('accepted a two-jump escort contract', accepted?.ok === true && accepted.route?.length === 3, JSON.stringify(accepted));
  checks.check('the escort is active', await page.waitFor(`!!globalThis.b5LastState?.missionSystem?.active`, 15000));
  const [a, b, c] = accepted.route;
  await sleep(2000);
  await hop('first gate', a, b, 'leg1');
  await sleep(2500);
  await hop('second gate', b, c, 'leg2');
  const after = await hud();
  checks.check('the last leg names no onward jump', after.jumpTo === null, JSON.stringify(after));
  await sleep(1500);
  await page.shot('after-second-hop');
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, 'results.json');
