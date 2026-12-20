// Headless Edge: the level picker on a Contracts terminal card, at a high level and at a picked lower level (owner 2026-12-05).
// Usage: node tools/validation/contract-picker-edge.mjs <port> [outDir]   (reuses contracts-terminal-host.mjs, which can set the contract level)
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/contract-picker');
const secrets = [], checks = createChecks(secrets);
let page, staging;
// Choose the first contract with a fight: only those have a level picker.
const chooseFight = `(()=>{const item=[...document.querySelectorAll('.contract-item')].find(e=>/Level \\d/.test(e.innerText));item?.click();return !!item;})()`;
try {
  page = await launchEdge({name: 'contract-picker', outDir, width: 1280, height: 720});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/contracts-terminal-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  checks.check('joined', await joinAsPilot(page, staging.url, 'Picker review'));
  await staging.command('year', {year: 2259});
  await staging.command('level', {level: 18});
  await staging.command('dock', {systemId: 'narn', siteId: 'narn-port'});
  checks.check('docked', await page.waitFor(`!!globalThis.b5LastState?.pilots?.find(p=>p.account)?.docked`, 20000));
  await sleep(2500);
  await page.click('#portServices button[data-service="missions"]');
  checks.check('a contract with a fight is listed', await page.waitFor(chooseFight, 15000));
  checks.check('a card has the level picker', await page.waitForSelector('.port-desk-panel [data-mission-level-picker]', 15000, {visible: true}));
  const bring = `document.querySelector('.port-desk-panel [data-mission-level-picker]').closest('.contract-detail').scrollIntoView({block:'start'})`;
  await page.js(bring); await sleep(500);
  const first = await page.js(`(()=>{const c=document.querySelector('.port-desk-panel [data-mission-level-picker]').closest('.contract-detail');return {text:c.innerText,options:[...c.querySelectorAll('select option')].length,value:c.querySelector('select').value}})()`);
  checks.check('picker lists levels 1 to 18, current selected', first.options === 18 && first.value === '18', JSON.stringify(first).slice(0, 400));
  const bar = await page.js(`(()=>{const b=document.querySelector('.contract-detail-bar'),g=b.querySelector('.contract-card-gear'),p=b.querySelector('select').getBoundingClientRect(),a=b.querySelector('button').getBoundingClientRect();return {oneRow:p.top<a.bottom&&a.top<p.bottom,gear:g?.innerText??'',gearCut:!!g&&g.scrollWidth>g.clientWidth+1};})()`);
  checks.check('gear note, level picker and Accept share one row, nothing cut off', bar.oneRow && /Possible gear/.test(bar.gear) && !bar.gearCut, JSON.stringify(bar));
  await page.shot('01-picker-current-level');
  await page.js(`(()=>{const s=document.querySelector('.port-desk-panel [data-mission-level-picker]');s.value='8';s.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  checks.check('card follows the pick (level 8)', await page.waitFor(`/Level 8\\b/.test(document.querySelector('.contract-item[aria-pressed="true"] .contract-item-meta')?.innerText ?? '')`, 10000));
  await page.js(bring); await sleep(500);
  const second = await page.js(`(()=>{const c=document.querySelector('.port-desk-panel [data-mission-level-picker]').closest('.contract-detail');return {text:c.innerText,value:c.querySelector('select').value}})()`);
  checks.check('picker keeps the pick and explains it', second.value === '8' && /level unchanged/.test(second.text), JSON.stringify(second).slice(0, 400));
  await page.shot('02-picker-lower-level');
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, 'results.json');
