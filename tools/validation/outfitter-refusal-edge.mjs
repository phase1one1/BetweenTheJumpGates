// Headless Edge check: a refused Bonded Storage order shows its reason under the item's action buttons.
// Usage: node tools/validation/outfitter-refusal-edge.mjs <basePort> [outDir]
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a base port.');
const outDir = resolve(process.argv[3] ?? '.tmp/outfitter-refusal');
const secrets = [], checks = createChecks(secrets), c = checks.check;
let page, staging;
const inline = () => page.js(`document.querySelector('#eq-inspector-ship .bonded-refusal')?.innerText ?? ''`);
try {
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/outfitter-refusal-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  const holdOrder=`{
    const send=WebSocket.prototype.send,decoder=new TextDecoder();
    WebSocket.prototype.send=function(data){
      if(window.holdDeposit&&(data instanceof ArrayBuffer||ArrayBuffer.isView(data))){
        const text=decoder.decode(data);
        if(text.includes('bondedStorage')&&text.includes('unfitDeposit')){
          window.resumeDeposit=()=>send.call(this,data);
          return;
        }
      }
      return send.call(this,data);
    };
  }`;
  page = await launchEdge({name: 'outfitter-refusal', outDir, width: Number(process.env.W ?? 1280), height: Number(process.env.H ?? 720), hooks:[holdOrder]});
  c('joined', await joinAsPilot(page, staging.url, 'Refusal check', {settleMs: 1500, focus: false}));
  c('dock', await page.clickText('Request docking'));
  await page.waitFor(`[...document.querySelectorAll('button')].some(b=>b.offsetParent&&b.innerText.trim().startsWith('Outfitter'))`, 30000);
  console.log((await staging.command('stock')).outcome?.result); await sleep(1500);
  c('open Outfitter', await page.clickText('Outfitter'));
  c('workspace', await page.waitForSelector('.outfitter-workspace', 20000)); await sleep(800);
  await page.click('[data-mount-slot=marines]');
  await page.waitForSelector('#eq-inspector-ship [data-action=unfitDeposit]');
  await page.js(`window.holdDeposit=true;document.querySelector('#eq-inspector-ship [data-action=unfitDeposit]').click()`);
  c('one click sends the order without a prompt',await page.js(`!!window.resumeDeposit&&!document.querySelector('dialog.bonded-confirm[open]')`));
  await staging.command('broke');
  await page.js(`window.resumeDeposit();window.holdDeposit=false`);
  await page.waitForSelector('#eq-inspector-ship .bonded-refusal',8000);
  const text = await inline();
  c('inline refusal shown under the buttons', /Refused: .*1 cr/.test(text), text);
  c('refusal sits right after the action row', await page.js(`document.querySelector('#eq-inspector-ship .oc-actions')?.nextElementSibling?.classList.contains('bonded-refusal')`));
  await page.js(`document.querySelector('#eq-inspector-ship .bonded-refusal')?.scrollIntoView({block:'center'})`); await sleep(300);
  await page.shot('01-refused-' + (process.env.W ?? 1280));
} catch (e) { c('script', false, e.stack ?? e.message); }
finally { staging?.stop(); await checks.finish(page, 'results.json'); }
