// Headless Edge check: the Outfitter ammunition inspector defaults to what the pilot can afford.
// Usage: node tools/validation/ammo-default-edge.mjs <host-url> [outDir]      (harness version, see tools/validation/lib/)
// Host (test-mode capable, use the "Private host controls" URL): node scripts/play.mjs --lan --port <port> --temporary --build
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {joinAsPilot, setTestMode} from './lib/host.mjs';
const [url, outDir = 'docs/reviews/evidence/ammo-default'] = process.argv.slice(2);
if (!url) throw new Error('Pass the host URL.');
const page = await launchEdge({name: 'ammo-default', outDir, height: 1000});
const checks = createChecks();
const c = checks.check;
const tab = (name) => page.js(`(()=>{const b=[...document.querySelectorAll('.outfitter-source-tabs [role=tab]')].find(b=>b.innerText.trim()===${JSON.stringify(name)});if(b){b.click();return true;}return false;})()`);
async function buy(outfitId, slot) {
  await page.click(`[data-mount-slot=${slot}]`); await sleep(400);
  const picked = await page.click(`[data-source=slot] .eq-tile[data-item-id="${outfitId}"]`); await sleep(400);
  if (!picked) return false;
  const bought = await page.click('#eq-inspector-slot [data-action=buy]'); await sleep(1200);
  return bought;
}
try {
  c('launched', await joinAsPilot(page, url, 'Ammo default', {settleMs: 2000, focus: false}));
  c('test mode on', await setTestMode(page, true) === 'ok'); await sleep(1500);
  c('dock', await page.clickText('Request docking'));
  await page.waitFor(`[...document.querySelectorAll('button')].some(b=>b.offsetParent&&b.innerText.trim().startsWith('Outfitter'))`, 30000);
  c('open Outfitter', await page.clickText('Outfitter'));
  c('ship view', await page.waitForSelector('.ship-stage', 20000)); await sleep(1000);
  await page.click('.ship-retrofit-toggle'); await sleep(400);
  c('install retrofit frame', await page.click('[data-action=install-retrofit-frame]'));
  await page.waitForSelector('[data-mount-slot=retrofit-port]', 15000);
  c('buy railgun on retrofit port', await buy('railgun', 'retrofit-port')); await sleep(800);
  const credits = () => page.js(`globalThis.b5LastState?.pilots?.find(x=>x.account)?.account.credits`);
  console.log('credits', await credits());
  c('test mode off', await setTestMode(page, false) === 'ok'); await sleep(1500);
  await page.clickText('Outfitter'); c('reopen ship view', await page.waitForSelector('.ship-stage', 20000)); await sleep(800);
  const inspect = async (name) => {
    await page.click('[data-action=all-equipment]'); await sleep(300);
    await tab('Dealer'); await sleep(300); await page.click('.outfitter-catalog .eq-tile[data-item-id="sabot"]'); await sleep(900);
    await page.click('#eq-inspector-dealer [data-action=buy-some]'); await sleep(300);
    const info = await page.js(`(()=>{const i=document.querySelector('#eq-inspector-dealer');const f=i?.querySelector('[data-action=fill-ammo]');const q=i?.querySelector('.ammo-order input');const b=i?.querySelector('[data-action=buy-ammo]');return {text:i?.innerText.replace(/\\n+/g,' | ').slice(0,400),value:q?.value,max:q?.max,button:b?.textContent,disabled:b?.disabled,fill:f?.textContent};})()`);
    console.log(name, JSON.stringify(info)); return info;
  };
  await inspect('rich');
  // Spend credits until fewer than a full load (32 rods) can be paid for.
  for (const outfit of ['vernierJets', 'defenseMinigun', 'gateScanner', 'pivotJets', 'compactScreen']) {
    if (await credits() <= 40) break;
    await page.click('[data-action=all-equipment]'); await tab('Dealer'); await sleep(300);
    if (await page.click(`.outfitter-catalog .eq-tile[data-item-id="${outfit}"]`)) { await sleep(400); await page.click('#eq-inspector-dealer [data-action=buy]'); await sleep(1300); }
    console.log('after', outfit, await credits());
  }
  console.log('credits now', await credits());
  const info = await inspect('poor'); const left = await credits();
  c('input default is affordable quantity', Number(info.value) === Math.floor(left / 2) || Number(info.value) === 32, JSON.stringify(info) + ' credits ' + left);
  c('input max never exceeds affordable', Number(info.max) <= Math.max(1, Math.floor(left / 2)));
  c('button enabled and priced', info.disabled === false && new RegExp('Buy ' + info.value + ' · ' + (info.value * 2) + ' cr').test(info.button), info.button);
  c('Fill offers the same rounds', new RegExp('(Fill|Buy ' + info.value + ' rounds?) · ' + (info.value * 2) + ' cr').test(info.fill), info.fill);
  await page.js(`document.querySelector('#eq-inspector-dealer')?.scrollIntoView({block:'center'})`); await sleep(400);
  await page.shot('01-affordable-default');
  c('buy the default', await page.click('#eq-inspector-dealer [data-action=buy-ammo]')); await sleep(1500);
  console.log('credits after buy', await credits());
} catch (e) { c('script', false, e.message); }
await checks.finish(page, 'results.json');
