// Headless Edge: the parts of a capital ship on the HUD. Selects a warship, steps through its parts with the ' key, shoots the launchers out and
// checks the card, the marker, the notice and the input the server receives. Screenshots go to <outDir>.
// Usage: node tools/validation/capital-parts-edge.mjs <port> <outDir>      (port from your assigned range)
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const port = Number(process.argv[2]), outDir = resolve(process.argv[3] ?? '.tmp/capital-parts');
if (!port) throw new Error('Pass a port from your assigned range.');
const secrets = [], checks = createChecks(secrets);
let page, staging;
const read = () => page.js(`(()=>{const pip=document.querySelector('#partPip'),row=document.querySelector('#targetParts');
  return {row:row.hidden?null:row.innerText.replace(/\\s+/g,' '),chosen:row.querySelector('[data-chosen]')?.dataset.part??'',pip:pip.hidden?null:pip.innerText,notice:document.querySelector('#combatNotice').textContent,
  overflow:[...row.children].some(c=>c.scrollWidth>c.clientWidth+1),name:document.querySelector('#targetName').textContent};})()`);
try {
  page = await launchEdge({name: 'capital-parts', outDir, width: 1280, height: 720});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/capital-parts-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  checks.check('joined', await joinAsPilot(page, staging.url, 'Parts review', {settleMs: 2500}));
  await staging.command('ship', {hullId: 'omega', name: 'EAS Damocles', yaw: Math.PI / 2});
  await sleep(2500);
  for (let n = 0; n < 8; n++) { await page.tap('Tab'); await sleep(400); if ((await read()).name === 'EAS Damocles') break; }
  let got = await read();
  checks.check('the card shows three whole parts', /Engines 100% Turrets 100% Launchers 100%/i.test(got.row ?? ''), JSON.stringify(got));
  await page.tap('Quote'); await sleep(500); got = await read();
  checks.check('the key chooses the engines', got.chosen === 'engines' && /engines/i.test(got.pip ?? ''), JSON.stringify(got));
  await page.shot('part-selected');
  await page.tap('Quote'); await page.tap('Quote'); await sleep(500); got = await read();
  checks.check('and then the launchers', got.chosen === 'launchers' && !got.overflow, JSON.stringify(got));
  checks.check('the server receives the choice', (await staging.command('shoot', {part: 'engines', rounds: 4})).state?.input === 'launchers');
  await sleep(700);
  let wear;
  for (let n = 0; n < 30 && !(wear?.launchers >= 1); n++) { wear = (await staging.command('shoot', {part: 'launchers', rounds: 4})).state?.wear; await sleep(200); }
  await page.waitFor(`document.querySelector('#combatNotice').textContent.includes('Launchers out')`, 5000).catch(() => {});
  await page.shot('part-destroyed'); got = await read();
  checks.check('the loss is announced and shown', /Launchers out/.test(got.notice) && /Launchers OUT/i.test(got.row ?? '') && got.chosen === '', JSON.stringify(got));
  await sleep(3500); await page.tap('Quote'); await page.tap('Quote'); await sleep(500); got = await read();
  checks.check('a dead part is skipped', got.chosen === 'turrets', JSON.stringify(got));
  await page.shot('card-states');
  await staging.command('ship', {hullId: 'hyperion', name: 'EAS Clarkstown', yaw: 2.6}); await sleep(2000);
  for (let n = 0; n < 8; n++) { await page.tap('Tab'); await sleep(400); if ((await read()).name === 'EAS Clarkstown') break; }
  await page.tap('Quote'); await sleep(500); await page.shot('cruiser-selected');
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
finally { await staging?.stop(); }
await checks.finish(page, 'results.json');
