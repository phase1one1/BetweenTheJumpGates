// Headless Edge check: the Outfitter railgun card shows "Strong against hulls" and its in-world quote in italics (owner request 2026-11-27).
// Usage: node tools/validation/weapon-quote-edge.mjs <port> [outDir]   (starts and stops its own temporary host on <port>)
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {joinAsPilot, setTestMode, startPlayHost} from './lib/host.mjs';
const [portArg, outDir = '.tmp/weapon-quote'] = process.argv.slice(2);
const host = await startPlayHost({port: Number(portArg)});
const page = await launchEdge({name: 'weapon-quote', outDir, width: 1400, height: 1000});
const checks = createChecks(host.secrets);
const c = checks.check;
const tab = (name) => page.js(`(()=>{const b=[...document.querySelectorAll('.outfitter-source-tabs [role=tab]')].find(b=>b.innerText.trim()===${JSON.stringify(name)});if(b){b.click();return true;}return false;})()`);
try {
  c('launched', await joinAsPilot(page, host.hostUrl, 'Quote check', {settleMs: 2000, focus: false}));
  c('test mode on', await setTestMode(page, true) === 'ok'); await sleep(1500);
  c('dock', await page.clickText('Request docking'));
  await page.waitFor(`[...document.querySelectorAll('button')].some(b=>b.offsetParent&&b.innerText.trim().startsWith('Outfitter'))`, 30000);
  c('open Outfitter', await page.clickText('Outfitter'));
  c('ship view', await page.waitForSelector('.ship-stage', 20000)); await sleep(1000);
  await tab('Dealer'); await sleep(400);
  c('pick railgun', await page.click('.outfitter-catalog .eq-tile[data-item-id="railgun"]')); await sleep(600);
  await page.js(`document.querySelector('#eq-inspector-dealer .oc')?.scrollIntoView({block:'start'})`); await sleep(300);
  await page.shot('01-railgun-card');
  await page.js(`document.querySelector('#eq-inspector-dealer .oc-about summary')?.click()`); await sleep(300);
  const card = await page.js(`(()=>{const i=document.querySelector('#eq-inspector-dealer .oc');const q=i?.querySelector('.oc-about .oc-quote');return {ident:i?.querySelector('.oc-ident')?.innerText,quote:q?.innerText,italic:q?getComputedStyle(q).fontStyle:null,quoteOutsideAbout:!!i?.querySelector(':scope > .oc-quote'),oldTable:!!i?.querySelector('.oc-full')};})()`);
  console.log(JSON.stringify(card));
  c('railgun identity line says strong against hulls', /strong against hulls/.test(card.ident ?? ''), card.ident);
  c('quote is in About, in italics', /hull like butter/.test(card.quote ?? '') && card.italic === 'italic', card.quote);
  c('no quote on the card face and no old data table', !card.quoteOutsideAbout && !card.oldTable, JSON.stringify(card));
  await page.js(`document.querySelector('#eq-inspector-dealer .oc-quote')?.scrollIntoView({block:'start'})`); await sleep(300);
  await page.shot('02-railgun-quote-and-about');
} catch (e) { c('script', false, e.message); }
finally { c('no page errors', page.errors.length === 0, page.errors[0]); await host.stop(); await checks.finish(page, 'results.json'); }
