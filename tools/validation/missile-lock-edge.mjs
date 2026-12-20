// Headless Edge check of the missile-lock banner against missile-lock-host.mjs (staged hostile missiles locked on the pilot).
// Usage: node tools/validation/missile-lock-edge.mjs <basePort> [outDir]   (uses basePort)
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a base port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/missile-lock');
const secrets = [], checks = createChecks(secrets); let page, staging;
const banner = () => page.js(`(()=>{const e=document.getElementById('missileLock');if(!e)return null;const r=e.getBoundingClientRect();
  return JSON.stringify({hidden:e.hidden,text:e.textContent,lit:e.hasAttribute('data-lit'),w:Math.round(r.width),top:Math.round(r.top)});})()`).then((v) => v && JSON.parse(v));
try {
  page = await launchEdge({name: 'missile-lock', outDir, width: 1280, height: 800});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/missile-lock-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...(staging.secrets ?? []));
  checks.check('joined', await joinAsPilot(page, staging.url, 'LockTest'));
  await sleep(1500);
  checks.check('no banner before a lock', (await banner())?.hidden === true, JSON.stringify(await banner()));
  const r = await staging.command('lock', {ranges: [1200, 2000]});
  checks.check('missiles staged', r.outcome.ok, JSON.stringify(r.outcome));
  await sleep(1200);
  const seen = new Set(); let last;
  for (let i = 0; i < 12; i++) { last = await banner(); seen.add(last?.lit); await sleep(70); }
  checks.check('banner shows count and range', last?.hidden === false && /MISSILE LOCK ×2 · 1\.2 km/.test(last.text), JSON.stringify(last));
  checks.check('banner flashes (lit and dark seen)', seen.has(true) && seen.has(false), JSON.stringify([...seen]));
  for (let i = 0; i < 20; i++) { if ((await banner())?.lit) break; await sleep(40); }
  await page.shot('01-missile-lock-lit');
  await staging.command('clear');
  await sleep(1000);
  checks.check('banner hides when unlocked', (await banner())?.hidden === true, JSON.stringify(await banner()));
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, 'results.json');
