// Headless Edge check of the compact exclusive signatures (Harmonic crystal core, Living sheath, Veil phase drive; item-affix-design 3.2).
// Usage: node tools/validation/compact-signatures-edge.mjs <port> [outDir]      port from your assigned range
// On a staging host (compact-signatures-host.mjs): fits each item through the real fit order, opens its installed card in the Outfitter
// (gold Unique label and signature line), then flies with the Veil phase drive and the Living sheath and shows the cues firing.
// Screenshots: 01-compact-signature-cards (the three cards side by side), 02-phase-slip-in-flight, 03-quiet-mending-in-flight.
import {join, resolve} from 'node:path';
import {mkdirSync} from 'node:fs';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {BOT_HOOK} from './lib/bot.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const [portArg, outArg = '.tmp/compact-signatures'] = process.argv.slice(2);
const port = Number(portArg);
if (!port) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(outArg);
mkdirSync(outDir, {recursive: true});
const secrets = [], checks = createChecks(secrets), c = checks.check;
let page, staging;
const cueText = () => page.js(`document.querySelector('#traitCueLine')?.textContent ?? ''`);
const items = [
  {outfit: 'crystalReactor', permit: 'vorlon', name: 'Harmonic crystal core', signature: /Signature · Held light: after 6 s without firing/},
  {outfit: 'sheathShield', permit: 'vorlon', name: 'Living sheath shield generator', signature: /Signature · Quiet mending: /},
  {outfit: 'phaseDrive', permit: 'shadow', name: 'Veil phase drive', signature: /Signature · Phase slip: /},
];
try {
  page = await launchEdge({name: 'compact-signatures', outDir: join(resolve('.tmp'), 'compact-signatures-run'), hooks: [BOT_HOOK], width: 1400, height: 900});
  const root = await buildClient(join(resolve('.tmp'), 'compact-signatures-client'));
  staging = await startStagingHost({script: 'tools/validation/compact-signatures-host.mjs', port, staticRoot: root, controlDir: join(resolve('.tmp'), 'compact-signatures-control')});
  secrets.push(...staging.secrets);
  c('joined', await joinAsPilot(page, staging.url, 'Compact check'));

  // 1. Cards: fit each item, open the Outfitter, click its slot; the installed card carries the gold Unique label and the signature line.
  const cards = [];
  for (const item of items) {
    const r = await staging.command('fit', item);
    c(item.outfit + ' fitted', r.outcome.ok, JSON.stringify(r.outcome));
    await sleep(1500);
    if (!(await page.js(`!!document.querySelector('.ship-stage')`))) {
      await page.waitFor(`[...document.querySelectorAll('button')].some(b=>b.offsetParent&&b.innerText.trim().startsWith('Outfitter'))`, 20000);
      await page.clickText('Outfitter');
      await page.waitForSelector('.ship-stage', 20000);
      await sleep(1200);
    }
    const clicked = await page.js(`(()=>{const b=[...document.querySelectorAll('.ship-stage [data-mount-slot]')].find(e=>(e.getAttribute('aria-label')??'').includes(${JSON.stringify(item.name)}));if(!b)return false;b.click();return true;})()`);
    c(item.outfit + ' slot shows the item', clicked);
    await sleep(800);
    const card = await page.js(`(()=>{const e=document.querySelector('#eq-inspector-ship .oc');return e?{text:e.innerText,html:e.outerHTML,signature:e.querySelector('.oc-signature')?.innerText??''}:null;})()`);
    c(item.outfit + ' card names it', card && card.text.includes(item.name), card?.text.slice(0, 120));
    c(item.outfit + ' card is Unique', card && /Unique/.test(card.text));
    c(item.outfit + ' card signature line', card && item.signature.test(card.signature), card?.signature);
    if (card) cards.push(card.html);
  }
  // One contact sheet: the three installed cards side by side, cloned into an overlay on the same page (same styles).
  await page.js(`(()=>{const o=document.createElement('div');o.id='contactSheet';o.style.cssText='position:fixed;inset:0;z-index:99999;display:flex;gap:18px;align-items:flex-start;justify-content:center;padding:24px;background:#071018;overflow:hidden';
    o.innerHTML=${JSON.stringify(cards.map((html) => '<div style="width:420px;flex:0 0 420px" class="eq-inspector">' + html + '</div>').join(''))};document.body.append(o);})()`);
  await sleep(500);
  await page.shot(join(outDir, '01-compact-signature-cards.png'));
  await page.js(`document.querySelector('#contactSheet')?.remove()`);

  // 2. Veil phase drive in flight: a hostile missile locks on, the drive slips out of phase (violet cue, chip active).
  let r = await staging.command('launch');
  c('in flight', r.outcome.ok);
  await sleep(2500);
  r = await staging.command('missileLock');
  c('missile locked on', r.outcome.ok, JSON.stringify(r.outcome));
  c('phase slip cue shown', await page.waitFor(`/Veil phase drive: phase slip/.test(document.querySelector('#traitCueLine')?.textContent ?? '')`, 8000), await cueText());
  await sleep(250);
  c('phase slip chip active', await page.js(`document.querySelector('#traitStrip [data-id=phaseDrive]')?.dataset.state==='active'`));
  c('cue never explains the Shadows', !/shadow/i.test(await cueText()), await cueText());
  await page.shot(join(outDir, '02-phase-slip-in-flight.png'));

  // 3. Living sheath in flight: a hit, five quiet seconds, then the mending cue and an active chip.
  r = await staging.command('hitShield', {damage: 140});
  c('sheath hit', r.outcome.ok, JSON.stringify(r.outcome));
  c('quiet mending cue shown', await page.waitFor(`/Living sheath: quiet mending/.test(document.querySelector('#traitCueLine')?.textContent ?? '')`, 12000), await cueText());
  await sleep(250);
  c('quiet mending chip active', await page.js(`document.querySelector('#traitStrip [data-id=sheathShield]')?.dataset.state==='active'`));
  await page.shot(join(outDir, '03-quiet-mending-in-flight.png'));
  c('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { c('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, 'results.json');
