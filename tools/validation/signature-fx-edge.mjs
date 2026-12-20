// Headless Edge check of the weapon Unique signature fire looks and one trait cue, through the real controls.
// Usage: node tools/validation/signature-fx-edge.mjs <port> <outDir>      (port from your assigned range)
// Fires Midnight at Proxima (blue), Red Mass Driver (crimson), Second Thunder (violet missile) and Silent Umbrella (lavender point defence)
// and checks the Cold lens pips on the HUD. Screenshots go to <outDir>; look at them.
import {writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {BOT_HOOK, gameState} from './lib/bot.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const port = Number(process.argv[2]);
const outDir = resolve(process.argv[3] ?? '.tmp/signature-fx');
if (!port) throw new Error('Pass a port from your assigned range.');
const secrets = [], checks = createChecks(secrets);
let page, staging;
const state = async () => await gameState(page);
const mine = async () => (await state())?.pilots.find((p) => p.account);
// hold: key down for this many ms; shots: screenshot times in ms from key down; total: how long to sample for. `afterShot` times are measured from the
// first shot of that weapon appearing in the state instead (a missile or slug in flight).
const cases = [
  {name: 'midnight', weapon: 'laserHead_uWeapon', fit: {hull: 'kestrel-interceptor', mount: 'keel', outfit: 'laserHead_u'}, key: 'KeyJ', hold: 1700, afterShot: [300, 900]},
  {name: 'red-mass-driver', weapon: 'railgun_uWeapon', fit: {hull: 'nial-retrofit', mount: 'ventral-gun', outfit: 'railgun_u', secondaryId: 'railgun_uWeapon'}, key: 'KeyK', hold: 1900, afterShot: [40, 220, 500]},
  {name: 'second-thunder', weapon: 'mediumLauncher_uWeapon', fit: {hull: 'kestrel-interceptor', mount: 'rack', outfit: 'mediumLauncher_u', distance: 2600}, key: 'KeyK', hold: 3200, afterShot: [250, 800]},
  {name: 'silent-umbrella', weapon: 'defenseLaser_uWeapon', fit: {hull: 'nial-retrofit', mount: 'ventral-gun', outfit: 'defenseLaser_u', distance: 450}, key: 'KeyK', hold: 2600, afterShot: [100, 250, 400, 550, 700, 850, 1000, 1150]},
];
try {
  page = await launchEdge({name: 'signature-fx', outDir, hooks: [BOT_HOOK], height: 900, width: 1400});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/signature-fx-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  checks.check('joined', await joinAsPilot(page, staging.url, 'Signature review', {settleMs: 2500}));
  for (const c of cases) {
    let r = await staging.command('fit', c.fit);
    checks.check(c.name + ': fitted', r.outcome.ok, JSON.stringify(r.outcome));
    await sleep(1800);
    await staging.command('refill');
    const fired = new Set(); let firstShotAt = null, shotsTaken = 0;
    const sample = async () => {
      for (const s of (await state())?.shots ?? []) { fired.add(s.weaponId); if (s.weaponId === c.weapon && firstShotAt === null) firstShotAt = Date.now(); }
    };
    await page.keyDown(c.key);
    const t0 = Date.now(); let released = false;
    while (Date.now() - t0 < c.hold + 1500 && shotsTaken < c.afterShot.length) {
      await sample();
      if (!released && Date.now() - t0 >= c.hold) { await page.keyUp(c.key); released = true; }
      if (firstShotAt !== null && Date.now() - firstShotAt >= c.afterShot[shotsTaken]) {
        await page.shot(`${c.name}-${++shotsTaken}`);
        // The same frame's centre, four times larger, so the colours of a thin trail can be judged.
        const r = await page.send('Page.captureScreenshot', {format: 'png', clip: {x: 560, y: 340, width: 280, height: 240, scale: 3}});
        writeFileSync(join(outDir, `${c.name}-zoom-${shotsTaken}.png`), Buffer.from(r.result.data, 'base64'));
      }
      await sleep(30);
    }
    if (!released) await page.keyUp(c.key);
    checks.check(c.name + ': its own weapon profile fired', fired.has(c.weapon), JSON.stringify([...fired]));
    await sleep(500);
  }
  // Cold lens: the pips build while the beam keeps hitting the same target.
  await staging.command('fit', cases[0].fit); await sleep(1500); await staging.command('refill');
  await page.keyDown('KeyJ'); await sleep(1700);
  const status = (await mine())?.traitStatus?.[0];
  const chips = await page.js(`(()=>{const e=document.querySelector('#reticleWeapons');return e?e.innerText+' '+[...e.querySelectorAll('[title]')].map(x=>x.title).join(' '):null;})()`);
  await page.shot('cold-lens-chips');
  await page.keyUp('KeyJ');
  checks.check('Cold lens status reaches the client', status?.trait === 'coldLens' && status.pips >= 1, JSON.stringify(status));
  checks.check('Cold lens pips show on the HUD', /Cold lens/.test(chips ?? '') && /●/.test(chips ?? ''), String(chips));
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, 'results.json');
