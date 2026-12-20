// Headless Edge, contract level (2026-11-28): the Contracts terminal card with "Threat: ... · Level N", and the result screen "Contract level N -> N+1"
// after a generated combat contract is won (the staging host only sets the pilot's level and destroys the raiders; board, accept and settlement are real).
// Usage: node tools/validation/contract-level-edge.mjs <port> [outDir]      (port from your assigned range; uses port and port+20)
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/contract-level');
const secrets = [], checks = createChecks(secrets);
let root;
async function session(label, width, height, port, last = false) {
  let page, staging;
  try {
    page = await launchEdge({name: 'contract-level-' + label, outDir, width, height});
    root ??= await buildClient(join(outDir, 'client'));
    staging = await startStagingHost({script: 'tools/validation/contracts-terminal-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control-' + label)});
    secrets.push(...staging.secrets);
    checks.check(label + ' joined', await joinAsPilot(page, staging.url, 'Level review'));
    await staging.command('year', {year: 2259});
    await staging.command('level', {level: 5});
    await staging.command('dock', {systemId: 'narn', siteId: 'narn-port'});
    checks.check(label + ' docked', await page.waitFor(`!!globalThis.b5LastState?.pilots?.find(p=>p.account)?.docked`, 20000));
    await sleep(2000);
    await page.click('#portServices button[data-service="missions"]');
    checks.check(label + ' offers listed', await page.waitForSelector('.port-desk-panel .contract-item', 15000, {visible: true}));
    const meta = await page.js(`[...document.querySelectorAll('.port-desk-panel .contract-item-meta')].map(e=>e.innerText.trim())`);
    checks.check(label + ' every row has a level tag', meta.length >= 1 && meta.every((t) => /(Level 5|No combat)$/.test(t)), JSON.stringify(meta));
    await page.shot(label + '-00-list');
    const index = await page.js(`[...document.querySelectorAll('.contract-item')].findIndex(e=>/Intercept/.test(e.innerText))`);
    checks.check(label + ' an intercept contract is listed', index >= 0);
    await page.js(`document.querySelectorAll('.contract-item')[${index}].click()`);
    await sleep(500);
    checks.check(label + ' detail shows Threat and a level picker', await page.js(`!!document.querySelector('.contract-detail .contract-card-threat')&&!!document.querySelector('.contract-detail [data-mission-level-picker]')`));
    await page.shot(label + '-01-contract-card');
    // A level change redraws the desk: the choice and keyboard focus stay.
    const chosen = await page.js(`document.querySelector('.contract-item[aria-pressed="true"]').dataset.contractItem`);
    await page.js(`(()=>{const i=document.querySelector('.contract-item[aria-pressed="true"]');i.focus();i.click();})()`);
    await page.js(`(()=>{const s=document.querySelector('.contract-detail [data-mission-level-picker]');s.value=String(Number(s.value)-1);s.dispatchEvent(new Event('change'));})()`);
    checks.check(label + ' level change shows in the list', await page.waitFor(`/Level 4/.test(document.querySelector('.contract-item[aria-pressed="true"]')?.innerText??'')`, 10000));
    checks.check(label + ' choice and focus kept after the level change', await page.js(`document.querySelector('.contract-item[aria-pressed="true"]')?.dataset.contractItem===${JSON.stringify(chosen)}&&document.activeElement?.dataset?.contractItem===${JSON.stringify(chosen)}`), await page.js(`JSON.stringify({sel:document.querySelector('.contract-item[aria-pressed="true"]')?.dataset.contractItem,active:document.activeElement?.tagName+':'+document.activeElement?.dataset?.contractItem,chosen:${JSON.stringify(chosen)}})`));
    await page.js(`(()=>{const s=document.querySelector('.contract-detail [data-mission-level-picker]');s.value=s.options[0].value;s.dispatchEvent(new Event('change'));})()`);
    checks.check(label + ' back at level 5', await page.waitFor(`/Level 5/.test(document.querySelector('.contract-item[aria-pressed="true"]')?.innerText??'')`, 10000));
    const accepted = await page.js(`(()=>{const b=[...document.querySelectorAll('.contract-detail-bar button')].find(x=>/Accept/.test(x.innerText)&&!x.disabled);if(!b)return false;b.click();return true;})()`);
    checks.check(label + ' accepted a combat contract', accepted);
    checks.check(label + ' run active', await page.waitFor(`!!globalThis.b5LastState?.missionSystem?.active`, 15000), await page.js(`globalThis.b5LastState?.missionSystem?.notice`));
    await sleep(1500);
    checks.check(label + ' raiders destroyed', /killed [1-9]/.test(JSON.stringify(await staging.command('killRaiders'))));
    checks.check(label + ' result opens', await page.waitForSelector('#missionResult[open]', 30000));
    await sleep(800);
    const result = await page.js(`document.querySelector('#missionResult')?.innerText ?? ''`);
    checks.check(label + ' result shows Contract level 5 → 6', /Contract level 5 → 6/.test(result), result.slice(0, 400));
    await page.shot(label + '-02-result');
    checks.check(label + ' no page errors', page.errors.length === 0, page.errors[0]);
  } catch (error) { checks.check(label + ' completed', false, String(error?.stack ?? error)); }
  staging?.stop();
  if (!last) await page?.close();
  return page;
}
await session('default', 1280, 720, base);
const lastPage = await session('narrow', 1000, 720, base + 20, true);
await checks.finish(lastPage, 'results.json');
