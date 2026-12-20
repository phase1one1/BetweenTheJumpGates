// Capital death sequence check: stages the sanctuary battle, parks the pilot beside the (invulnerable) Narn cruiser, and injects one capital reactor-breach
// impact row on it into the client's snapshots (a rendering fixture; the sim's own capital death is off-screen in this scene). Usage: node tools/validation/cinematic-death-edge.mjs <port> [outDir]
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
import {startFilmstrip} from './lib/filmstrip.mjs';
const base = Number(process.argv[2]); if (!base) throw new Error('Pass a port.');
const outDir = resolve(process.argv[3] ?? '.tmp/cinematic-death'), secrets = [], checks = createChecks(secrets);
let page, staging, film;
const HOOK = `Object.defineProperty(globalThis,'b5LastState',{configurable:true,get(){return this.__s},set(v){if(v&&window.__impactFn)v.impacts=[...(v.impacts||[]),window.__impactFn(v)];this.__s=v;}});`;
try {
  page = await launchEdge({name: 'cinematic-death', outDir, width: 1280, height: 720, hooks: [HOOK]});
  film = await startFilmstrip(page, {outDir: join(outDir, 'filmstrips'), secrets});
  staging = await startStagingHost({script: 'tools/validation/cinematic-host.mjs', port: base, staticRoot: await buildClient(join(outDir, 'client')), controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  checks.check('joined', await joinAsPilot(page, staging.url, 'Cine death'));
  checks.check('staged', (await staging.command('start', {bounty: false}))?.outcome?.result?.ok === true);
  await staging.command('bot', {on: false});
  await sleep(1500);
  await staging.command('relaunch'); await sleep(1500);
  const s = (await staging.command('status'))?.outcome?.result; const c = s.cruiser;
  checks.check('cruiser found', !!c, JSON.stringify(c));
  const cid = await page.js(`JSON.stringify((globalThis.b5LastState?.traffic??[]).filter(t=>t.name&&/cruiser/i.test(t.name)).map(t=>t.id))`);
  console.log('cruiser ids', cid);
  await page.js(`window.__t0=null;window.__impactFn=v=>{window.__t0??=v.tick;return {id:999001,tick:window.__t0,detonateTick:window.__t0+45,expiresAt:window.__t0+45+150,layer:'destruction',targetId:${JSON.stringify((JSON.parse(cid)[0])??'x')},hullId:'drone',x:${c.x},y:${c.y},z:${c.z},yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0,radius:90,blastClass:'capital',blastRadius:400,playerDefeat:false,detonated:v.tick>=window.__t0+45,remaining:Math.max(0,(window.__t0+45-v.tick)/15)}}`);
  film.moment('capital death');
  for (const [name, ms] of [['d1-buildup', 1800], ['d2-flash', 2000], ['d3-breakup', 1500], ['d4-late', 2500]]) { await sleep(ms); await page.shot(name); }
  await sleep(4000);
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, 'results.json');
