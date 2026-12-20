// Quick check of the beat bars and canon line over the bottom HUD: injects one beat right after the sanctuary mission starts. Usage: node tools/validation/cinematic-line-edge.mjs <port> [outDir]
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const base = Number(process.argv[2]); if (!base) throw new Error('Pass a port.');
const outDir = resolve(process.argv[3] ?? '.tmp/cinematic-line'), secrets = [], checks = createChecks(secrets);
let page, staging;
const HOOK = `Object.defineProperty(globalThis,'b5LastState',{configurable:true,get(){return this.__s},set(v){if(v&&window.__beats)v.missionBeats=window.__beats;this.__s=v;}});`;
try {
  page = await launchEdge({name: 'cinematic-line', outDir, width: 1280, height: 720, hooks: [HOOK]});
  staging = await startStagingHost({script: 'tools/validation/cinematic-host.mjs', port: base, staticRoot: await buildClient(join(outDir, 'client')), controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  checks.check('joined', await joinAsPilot(page, staging.url, 'Cine line'));
  checks.check('staged', (await staging.command('start', {bounty: false}))?.outcome?.result?.ok === true);
  await staging.command('bot', {on: false}); await sleep(2500);
  await page.js(`window.__beats=[{id:'b1',focus:{entityIds:[],x:0,y:0,z:3000},seconds:12,cue:null,line:{speaker:'Ivanova',text:'Warship at the gate. Somebody tell me this is a drill.'},expiresAt:Date.now()+15000}]`);
  await sleep(2500); await page.shot('line-mid');
  await page.js(`window.dispatchEvent(new Event('blur'))`);
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, 'results.json');
