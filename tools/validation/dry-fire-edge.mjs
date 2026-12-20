// Headless Edge: empty the starter coilgun, then press K and check the dry-fire line.
// Usage: node tools/validation/dry-fire-edge.mjs <url> <outDir>      (harness version, see tools/validation/lib/)
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {joinAsPilot} from './lib/host.mjs';
const [url, outDir] = process.argv.slice(2);
const page = await launchEdge({name: 'dry-fire', outDir, height: 1000});
const checks = createChecks();
try {
  checks.check('assignment', await joinAsPilot(page, url, 'Dry fire review', {settleMs: 2500}));
  const rounds = () => page.js(`(document.body.innerText.match(/(\\d+) Coilgun rounds/)||[])[1]`);
  console.log('rounds start', await rounds());
  const t0 = Date.now(); let r;
  while (Date.now() - t0 < 120000) { await page.keyDown('KeyK'); await sleep(900); await page.keyUp('KeyK'); await sleep(250); r = await rounds(); if (r === '0') break; }
  console.log('rounds after firing', r, 'secs', Math.round((Date.now() - t0) / 1000));
  await sleep(800);
  await page.keyDown('KeyK'); await sleep(400);
  const line = await page.js(`(()=>{const d=document.querySelector('#dryFire');return {hidden:d?.hidden,text:d?.innerText,visible:!!d&&d.getBoundingClientRect().height>0};})()`);
  console.log('dry fire', JSON.stringify(line));
  await page.shot('01-dry-fire');
  await sleep(1500); console.log('held 1.9s', JSON.stringify(await page.js(`document.querySelector('#dryFire')?.innerText`)));
  await page.keyUp('KeyK'); await sleep(3200);
  console.log('after release', JSON.stringify(await page.js(`({hidden:document.querySelector('#dryFire')?.hidden})`)));
  checks.check('dry-fire line shown while held', line?.visible === true, JSON.stringify(line));
  checks.check('ammo reached zero', r === '0', 'rounds ' + r);
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
await checks.finish(page, 'results.json');
