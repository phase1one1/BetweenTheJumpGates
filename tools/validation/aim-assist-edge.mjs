// Headless Edge check of the sticky-reticle aim assist (retuned 2026-11-27):
//   Part A, projectile weapon (kestrel-interceptor, unguided primary): the lead marker is drawn large; with the reticle inside it the nose
//     is pulled onto the lead point; outside it nothing moves the nose (also not toward the hull); host setting off stops it.
//   Part B, beam weapon (frazi-advanced, beam primary, no lead marker): a slight pull only while the reticle is over the hull, none off it.
//   Part C: the host checkbox round-trips on a real temporary host.
// A static drone sits 800 m ahead (radius 14 m, 1.0 deg apparent), so the lead point is the drone centre. The pilot is held still with an idle
// stick; the staging host reports the pilot's yaw, which only the assist can change.
// Usage: node tools/validation/aim-assist-edge.mjs <port> <outDir>      (port from your assigned range; uses port and port+10)
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startPlayHost, startStagingHost} from './lib/host.mjs';

const port = Number(process.argv[2]);
const outDir = resolve(process.argv[3] ?? '.tmp/aim-assist');
if (!port) throw new Error('Pass a port from your assigned range.');
const secrets = [], checks = createChecks(secrets);
let page, staging, play;
const cue = () => page.js(`(()=>{const r=document.querySelector('#reticle');return {assist:r?.dataset.assist??null,hidden:r?.hidden,state:globalThis.b5LastState?.aimAssist};})()`);
const geometry = () => page.js(`(()=>{const p=document.querySelector('#leadPip'),r=document.querySelector('#reticle');const pb=p.getBoundingClientRect(),rb=r.getBoundingClientRect();return {pipHidden:p.hidden,pipW:Math.round(pb.width),pipX:pb.x+pb.width/2,pipY:pb.y+pb.height/2,retHidden:r.hidden,retX:rb.x+rb.width/2,retY:rb.y+rb.height/2};})()`);
const yawNow = async () => (await staging.command('probe')).state.yawDeg;
// Put the nose `deg` off the target, wait `ms` with an idle stick and report how far it moved (negative = toward the target).
const hold = async (deg, ms) => { await staging.command('yaw', {deg}); await sleep(ms); return (await yawNow()) - deg; };
try {
  page = await launchEdge({name: 'aim-assist', outDir, height: 900});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/aim-assist-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  checks.check('joined', await joinAsPilot(page, staging.url, 'Aim review', {settleMs: 2500}));

  // ---- Part A: projectile weapon, lead marker.
  let r = await staging.command('stage', {fit: 'kestrel-interceptor'});
  checks.check('staged with an unguided projectile primary', r.outcome.ok && r.state.loadoutId === 'kestrel-interceptor', JSON.stringify(r));
  await sleep(1500);
  await page.tap('KeyT'); await sleep(1200);
  await staging.command('yaw', {deg: 0}); await sleep(1200);
  let g = await geometry();
  console.log('geometry on the lead', JSON.stringify(g));
  checks.check('lead marker is drawn at the assist zone size (33 px, 1 degree at the reference view, owner 2026-11-27)', !g.pipHidden && Math.round(g.pipW) === 33, JSON.stringify(g));
  checks.check('reticle sits inside the marker with the nose on the lead', Math.hypot(g.retX - g.pipX, g.retY - g.pipY) < g.pipW / 2, JSON.stringify(g));
  await page.shot('01-projectile-lead-marker-on-lead');

  // 0.8 deg off = inside the 1.25 deg marker: the pull must bring the nose onto the lead.
  const inside = await hold(0.8, 3500);
  const insideGeom = await geometry();
  checks.check('projectile: reticle inside the marker is pulled onto the lead (0.8 deg off settles to within 0.1 deg)', Math.abs(0.8 + inside) < 0.1, 'moved ' + inside.toFixed(3));
  await staging.command('yaw', {deg: 1.0}); await sleep(250);
  await page.shot('02-projectile-reticle-inside-marker');
  const insideShot = await geometry();
  checks.check('...the reticle was inside the drawn circle while being pulled', Math.hypot(insideShot.retX - insideShot.pipX, insideShot.retY - insideShot.pipY) < insideShot.pipW / 2 + 2, JSON.stringify(insideShot));
  // Outside: 2.0 deg off (also inside the old 4 deg cone and across the hull edge) = no effect at all.
  const outside = await hold(2.0, 3000);
  checks.check('projectile: reticle outside the marker has zero effect (2 deg off does not move; 0.05 allows the ship\'s own leftover turn rate after the staged yaw)', Math.abs(outside) < 0.05, 'moved ' + outside.toFixed(4));
  const outsideGeom = await geometry();
  checks.check('...the reticle is outside the drawn circle', Math.hypot(outsideGeom.retX - outsideGeom.pipX, outsideGeom.retY - outsideGeom.pipY) > outsideGeom.pipW / 2, JSON.stringify(outsideGeom));
  await page.shot('03-projectile-reticle-outside-marker');
  const far = await hold(6.0, 2000);
  checks.check('projectile: 6 deg off does not move either', Math.abs(far) < 0.01, 'moved ' + far.toFixed(4));
  await staging.command('assist', {on: false}); await sleep(1200);
  const off = await hold(0.8, 2500);
  checks.check('host setting off: 0.8 deg off does not move', Math.abs(off) < 0.01, 'moved ' + off.toFixed(4));
  await staging.command('assist', {on: true}); await sleep(1200);

  // ---- Part B: beam weapon, no lead marker.
  await staging.command('stage', {fit: 'frazi-advanced'}); await sleep(1500);
  await page.tap('KeyT'); await sleep(1200);
  await staging.command('yaw', {deg: 0}); await sleep(1200);
  g = await geometry();
  checks.check('beam fit shows no lead marker', g.pipHidden === true, JSON.stringify(g));
  const onHull = await hold(0.6, 3000);
  checks.check('beam: reticle over the hull (0.6 deg, hull radius 1.0 deg) gets a slight pull toward the centre', onHull < -0.02 && onHull > -0.6 + 0.02, 'moved ' + onHull.toFixed(4));
  const rate = onHull;
  const offHull = await hold(1.6, 3000);
  checks.check('beam: reticle off the hull (1.6 deg) gets nothing', Math.abs(offHull) < 0.01, 'moved ' + offHull.toFixed(4));
  await page.shot('04-beam-off-target');
  await hold(0.6, 300); await page.shot('05-beam-on-target');
  // The beam pull is much weaker than the lead pull: compare over the same 1.5 s from the same 0.6 deg offset.
  const beamShort = await hold(0.6, 1500);
  checks.check('beam pull is slight: after 1.5 s it has moved less than the lead pull settles in', Math.abs(beamShort) < 0.45, 'moved ' + beamShort.toFixed(4));
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
  staging.stop(); staging = null;

  // ---- Part C: the host checkbox, on a real temporary host with the private host link.
  play = await startPlayHost({port: port + 10});
  secrets.push(...play.secrets);
  checks.check('joined as host', await joinAsPilot(page, play.hostUrl, 'Aim host', {settleMs: 2500}));
  const box = () => page.js(`(()=>{const b=document.querySelector('#aimAssist');return {exists:!!b,disabled:b?.disabled,checked:b?.checked,state:globalThis.b5LastState?.aimAssist};})()`);
  let b = await box();
  checks.check('host sees an enabled checkbox, on by default', b.exists && !b.disabled && b.checked && b.state === true, JSON.stringify(b));
  await page.js(`(()=>{const b=document.querySelector('#aimAssist');b.checked=false;b.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  for (let t = Date.now(); Date.now() - t < 5000 && (await box()).state !== false; await sleep(200));
  b = await box();
  checks.check('host turns it off: server state follows', b.state === false && b.checked === false, JSON.stringify(b));
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
finally { staging?.stop(); play?.stop(); }
await checks.finish(page, 'results.json');
