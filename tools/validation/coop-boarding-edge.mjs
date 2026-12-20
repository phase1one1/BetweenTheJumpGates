// Two headless Edge pilots beside one disabled prize. B selects it and does nothing else; A selects and boards it. Records the ship in each client and on the server.
// Usage: node tools/validation/coop-boarding-edge.mjs <port> <outDir> [fail]
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const port = Number(process.argv[2]), outDir = resolve(process.argv[3] ?? '.tmp/coop-boarding'), fail = process.argv.includes('fail'), wave = process.argv.includes('wave');
if (!port) throw new Error('Pass a port.');
const secrets = [], checks = createChecks(secrets), log = [];
let a, b, staging, stagedId = 'harbor-pirate';
const probe = (p) => p.js(`(()=>{const s=globalThis.b5LastState,id=${JSON.stringify(stagedId)},banner=(document.querySelector('#lawBanner')&&!document.querySelector('#lawBanner').hidden)?document.querySelector('#lawBanner').innerText:'',row=[...(s?.targets??[]),...(s?.traffic??[])].find(x=>x.id===id);
  let st;try{st=globalThis.b5SoakStats?.();}catch(e){st={targets:'err'}}return {inSnapshot:!!row,row:row&&{state:row.boardingState,hull:Math.round(row.hull),destroyed:row.destroyed},sceneTargets:st?.targets,sceneTraffic:st?.traffic,
  card:(document.querySelector('#targetCard')?.innerText||'').slice(0,120),notice:banner,exists:!!document.querySelector('#lawBanner'),old:[...document.querySelectorAll('#flightLaw .law-alert,#flightLaw [role=alert],#flightLaw .alert')].map(e=>e.hidden?'':e.innerText).join('|').slice(0,120)}})()`);
const sample = async (tag) => { const r = (await staging.command('report')).state; log.push({tag, t: Date.now(), server: r, a: await probe(a), b: await probe(b)}); };
try {
  a = await launchEdge({name: 'apollo', outDir, height: 720, width: 1280});
  b = await launchEdge({name: 'friend', outDir, height: 720, width: 1280});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/coop-boarding-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  checks.check('A joined', await joinAsPilot(a, staging.url, 'Apollo', {settleMs: 2000, focus: false}));
  checks.check('B joined', await joinAsPilot(b, staging.url, 'Friend', {settleMs: 2000, focus: false}));
  const st = await staging.command('stage', {fail, wave}); stagedId=st.outcome.result; console.log('stage', JSON.stringify(st.outcome), JSON.stringify(st.state));
  await sleep(2500);
  for (const p of [a, b]) await p.js("document.querySelector('#space')?.focus()");
  for (const p of [b, a]) { await p.tap('KeyY'); await sleep(600); }
  await sample('selected');
  await a.shot('01-apollo-before'); await b.shot('01-friend-before');
  console.log('A card:', (await probe(a)).card, '\nB card:', (await probe(b)).card);
  const sent = await a.clickText('Send boarding team'); checks.check('A sent the boarding team', sent);
  for (let i = 0; i < 16; i++) {
    await sleep(500); await sample('t' + (i * .5 + .5));
    if (i === 3) { await a.shot('02-apollo-channel'); await b.shot('02-friend-channel'); }
    if (fail && i >= 3 && i <= 12) { await a.shot('f' + String(i).padStart(2, '0') + '-apollo'); await b.shot('f' + String(i).padStart(2, '0') + '-friend'); }
  }
  await a.shot('03-apollo-after'); await b.shot('03-friend-after');
  const comms = async (p) => { await p.js(`[...document.querySelectorAll('button')].find(x=>/Comms log/.test(x.textContent))?.click()`); await sleep(600); const t = await p.js(`(document.querySelector('dialog[open]')?.innerText||'').slice(-500)`); await p.js(`document.querySelector('dialog[open] .close, dialog[open] button[aria-label^="Close"]')?.click()`); return t; };
  console.log('A comms:', JSON.stringify(await comms(a))); console.log('B comms:', JSON.stringify(await comms(b)));
  console.log('A errors', JSON.stringify(a.errors), 'B errors', JSON.stringify(b.errors));
  const final = log.at(-1);
  checks.check('server kept the prize' + (fail ? ' (fail run: expect scuttle)' : ''), fail ? true : final.server.inWorld && final.server.state === 'plundered', JSON.stringify(final.server));
  for (const row of log) console.log(row.tag, JSON.stringify({s: row.server.state + '/' + row.server.inWorld, a: [row.a.inSnapshot, row.a.sceneTargets, row.a.row?.state], b: [row.b.inSnapshot, row.b.sceneTargets, row.b.row?.state], an: row.a.notice, bn: row.b.notice, ex: row.a.exists}));
} catch (error) {
  checks.check('script ran to the end', false, error.stack);
} finally {
  try { await b?.close(); } catch {}
  await staging?.stop();
}
await checks.finish(a, 'results.json');
