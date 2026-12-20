// Headless Edge check of the 2026-11-27 weapon rules through the real controls: mixed secondaries and the 0 key,
// the held White Star beam until the capacitor is empty, the collimator burst.
// Usage: node tools/validation/weapon-rules-edge.mjs <port> <outDir>      (port from your assigned range)
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {BOT_HOOK, gameState} from './lib/bot.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const port = Number(process.argv[2]);
const outDir = resolve(process.argv[3] ?? '.tmp/weapon-rules');
if (!port) throw new Error('Pass a port from your assigned range.');
const secrets = [], checks = createChecks(secrets);
let page, staging;
const me = async () => (await gameState(page))?.pilots.find((p) => p.account);
const hud = () => page.js(`(()=>({ammo:document.querySelector('#ammo')?.innerText,cycle:(()=>{const c=document.querySelector('#secondaryCycle');return c&&!c.hidden?c.innerText:null;})()}))()`);
try {
  page = await launchEdge({name: 'weapon-rules', outDir, hooks: [BOT_HOOK], height: 1000});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/weapon-rules-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  checks.check('joined', await joinAsPilot(page, staging.url, 'Rules review', {settleMs: 2500}));

  // 1. White Star with four fusion emitters and a railgun: two secondary types.
  let r = await staging.command('fit', {fit: 'ranger-mixed'});
  checks.check('staged White Star fit', r.outcome.ok, JSON.stringify(r.outcome));
  await sleep(1500);
  const first = await hud();
  checks.check('HUD shows Secondary 1/2 and the key hint', /Secondary 1\/2 ·\s*\.\s*→ Railgun/.test(first.cycle ?? ''), JSON.stringify(first));
  // Weapons that fire while `key` is held for `ms` and for 0.8 s after release (a charged rod leaves on release).
  // Shots already in flight when the key goes down are ignored.
  const seen = async (ms, key) => {
    const ids = new Set(), me0 = (await me()).id, old = new Set(((await gameState(page))?.shots ?? []).map((s) => s.id));
    const sample = async () => { for (const s of (await gameState(page))?.shots ?? []) if (s.ownerId === me0 && !old.has(s.id)) ids.add(s.weaponId); };
    await page.keyDown(key);
    for (let t = Date.now(); Date.now() - t < ms; await sleep(60)) await sample();
    await page.keyUp(key);
    for (let t = Date.now(); Date.now() - t < 800; await sleep(60)) await sample();
    return [...ids];
  };
  const firstFired = await seen(1200, 'KeyK');
  checks.check('first type (fusion) fires alone', firstFired.length >= 1 && firstFired.every((w) => w === 'rangerFusion'), JSON.stringify(firstFired));
  await page.shot('01-type1-fusion');
  await page.tap('Period'); await sleep(700);
  const second = await hud();
  checks.check('the . key switches to the railgun', /Secondary 2\/2/.test(second.cycle ?? '') && /Railgun|Coilgun/.test(second.ammo), JSON.stringify(second));
  await page.shot('02-type2-railgun');
  await page.setViewport(390, 800, true); await sleep(800);
  await page.shot('02b-type2-phone');
  await page.setViewport(1400, 1000, false); await sleep(800);
  const secondFired = await seen(2600, 'KeyK');
  checks.check('after switching only the railgun fires', secondFired.length >= 1 && secondFired.every((w) => w === 'tungstenRail'), JSON.stringify(secondFired));
  await page.tap('Period'); await sleep(600);
  checks.check('. wraps back to type 1', /Secondary 1\/2/.test((await hud()).cycle ?? ''));

  // 2. Held White Star beam until the capacitor is empty.
  await staging.command('refill');
  await sleep(500);
  const samples = []; let sawBeam = false, shotTaken = false, endedAt = null;
  await page.keyDown('KeyJ');
  const t0 = Date.now();
  for (; Date.now() - t0 < 14000; await sleep(200)) {
    const st = await gameState(page), pilot = st?.pilots.find((p) => p.account);
    const beam = (st?.shots ?? []).some((s) => s.sustained && s.ownerId === pilot?.id);
    samples.push({t: Date.now() - t0, cap: Math.round(pilot?.capacitor ?? -1), beam});
    if (beam) sawBeam = true;
    if (beam && !shotTaken && Date.now() - t0 > 1500) { shotTaken = true; await page.shot('03-beam-held'); }
    if (sawBeam && !beam) { endedAt = Date.now() - t0; break; }
  }
  const burning = samples.filter((s) => s.beam).length;
  checks.check('beam burned while J was held, longer than the old 2.6 s cycle', burning * .2 > 2.6, 'burned ' + (burning * .2).toFixed(1) + ' s');
  checks.check('beam went dark on its own with J still down (capacitor empty)', endedAt !== null, 'ended at ' + endedAt + ' ms, capacitor ' + samples.at(-1)?.cap);
  await sleep(1500);
  const restarted = ((await gameState(page))?.shots ?? []).some((s) => s.sustained);
  checks.check('no stutter restart while J stays down', !restarted);
  await page.keyUp('KeyJ'); await sleep(2500);
  await page.keyDown('KeyJ'); await sleep(600);
  checks.check('releasing and pressing again lights it', ((await gameState(page))?.shots ?? []).some((s) => s.sustained));
  await page.keyUp('KeyJ'); await sleep(600);
  checks.check('beam ends on release', !((await gameState(page))?.shots ?? []).some((s) => s.sustained));

  // 3. Collimator burst on a Meridian.
  r = await staging.command('fit', {fit: 'collimator'});
  checks.check('staged collimator fit', r.outcome.ok, JSON.stringify(r.outcome));
  await sleep(2500);
  r = await staging.command('refill');
  const before = r.state;
  // Sample shot births fast while a single tap fires one burst.
  await page.js(`(()=>{window.__burst=[];window.__burstOn=true;const t0=performance.now();const seen=new Set();const id=setInterval(()=>{const s=globalThis.b5LastState;if(s)for(const x of s.shots)if(x.weaponId==='threadBurst'&&!seen.has(x.id)){seen.add(x.id);window.__burst.push(Math.round(performance.now()-t0));}if(!window.__burstOn)clearInterval(id);},3);})()`);
  await page.tap('KeyJ', 60);
  const after = (await staging.command('where')).state;
  await page.shot('04-burst');
  await sleep(1200);
  const times = await page.js('window.__burst'); await page.js('window.__burstOn=false');
  const done = (await staging.command('where')).state;
  checks.check('one tap looses three pulses', times.length === 3, 'frames at ' + JSON.stringify(times) + ' ms');
  checks.check('the three pulses span about 0.2 s', times.length === 3 && times[2] - times[0] < 400, JSON.stringify(times) + ' (arrival times; headless snapshot batching blurs the exact 0.1 s spacing, the sim test pins it)');
  checks.check('the burst cost about 40 capacitor in one go', before.capacitor - after.capacitor > 30 && before.capacitor - after.capacitor < 46, before.capacitor + ' -> ' + after.capacitor);
  checks.check('three pulses of 7.5 landed', Math.abs(done.targetDamage - 22.5) < 0.3, 'damage ' + done.targetDamage);
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, 'results.json');
