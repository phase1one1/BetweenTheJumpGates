// Headless Edge check: the star chart outlines each system by its navy's stance, and a hostile navy's combat alert says why.
// Usage: node tools/validation/navy-hostility-edge.mjs <port> [outDir]    (ports port..port+9; builds the client into outDir/client)
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const port = Number(process.argv[2]);
if (!port) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/navy-hostility');
const secrets = [], checks = createChecks(secrets), c = checks.check;
const root = await buildClient(join(outDir, 'client'));
const staging = await startStagingHost({script: 'tools/validation/navy-hostility-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
secrets.push(...staging.secrets);
const page = await launchEdge({name: 'navy', outDir, width: 1280, height: 720});
try {
  c('joined', await joinAsPilot(page, staging.url, 'Apollo', {focus: false}));
  c('standings set', (await staging.command('standings')).outcome.ok);
  await sleep(2500);
  const stance = () => page.js(`JSON.stringify(Object.entries(globalThis.b5LastState?.systemStance ?? {}).map(([id,v])=>id+':'+v.stance))`);
  console.log('stance', await stance());
  for (const [size, width, height] of [['1280', 1280, 720], ['1000', 1000, 720]]) {
    await page.js(`document.getElementById('openAtlas').click()`);
    await sleep(1200);
    await page.shot('chart-' + size);
    // pick a hostile system so the dossier states the reason
    await page.js(`(()=>{const s=document.getElementById('atlasSystems');const o=[...s.options].find(o=>o.text==='Narn');if(o){s.value=o.value;s.dispatchEvent(new Event('change'));}})()`);
    await sleep(800);
    await page.shot('chart-' + size + '-hostile');
    c('dossier reason shown (' + size + ')', await page.js(`document.getElementById('atlasStance').hidden===false && /hostile/.test(document.getElementById('atlasStance').textContent)`));
    console.log('reason', await page.js(`document.getElementById('atlasStance').textContent`));
    await page.js(`document.querySelector('.atlasClose').click()`);
    await sleep(500);
    await page.setViewport(width === 1280 ? 1000 : 1280, height);
  }
  const alert = await staging.command('alert');
  c('alert staged', alert.outcome.ok, JSON.stringify(alert.outcome));
  await sleep(2500);
  console.log('traffic', await page.js(`JSON.stringify((globalThis.b5LastState?.traffic??[]).map(s=>[s.id,s.aggressor,s.armed,s.hostileReason,s.hull]))`), await page.js(`globalThis.b5LastState?.systemId+' '+globalThis.b5LastState?.pilots?.find(x=>x.account)?.id`));
  console.log('warning text', await page.js(`document.getElementById('combatWarning')?.textContent`));
  c('combat alert carries the reason', await page.js(`/hostile:/.test(document.getElementById('combatWarning')?.textContent ?? '')`));
  await page.shot('combat-alert');
} catch (e) { c('script', false, e.message); }
finally { staging.stop(); }
await checks.finish(page, 'results.json');
