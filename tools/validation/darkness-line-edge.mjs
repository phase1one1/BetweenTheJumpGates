// node tools/validation/darkness-line-edge.mjs <assigned port> [outDir]
import {mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createChecks,launchEdge,sleep} from './lib/edge.mjs';
import {BOT_HOOK,botOn} from './lib/bot.mjs';
import {buildClient,joinAsPilot,startStagingHost} from './lib/host.mjs';
import {startFilmstrip} from './lib/filmstrip.mjs';

const port = Number(process.argv[2]);
if (!Number.isInteger(port) || port < 3700 || port > 3790) throw Error('Use an assigned port in 3700–3790.');
const outDir = resolve(process.argv[3] ?? '.tmp/darkness-flight');
mkdirSync(outDir,{recursive:true});
const secrets = [], checks = createChecks(secrets), labels = new Set();
let page, staging, film, start, last, samples, strips;
async function command(name) {
  const result = await staging.command(name,{},8000);
  if (!result.outcome.ok) throw Error(result.outcome.error);
  return result;
}
function moment(label) {
  if (labels.has(label)) return;
  labels.add(label);
  console.log(label);
  film.moment(label,{force:true});
}

try {
  const root = await buildClient(join(outDir,'client'));
  page = await launchEdge({name:'darkness-line',outDir,width:1280,height:720,reducedMotion:false,hooks:[BOT_HOOK]});
  staging = await startStagingHost({script:'tools/validation/darkness-line-host.mjs',port,
    staticRoot:root,controlDir:join(outDir,'control')});
  secrets.push(...staging.secrets);
  if (!await joinAsPilot(page,staging.url,'Line review',{focus:false})) throw Error('Could not join the disposable host');
  start = (await command('seed')).state;
  if (!await page.waitFor('globalThis.b5LastState?.pilots?.some(p=>p.account && p.docked && p.portId==="sol-port")',25000))
    throw Error('Io berth unavailable');
  film = await startFilmstrip(page,{outDir:join(outDir,'filmstrips'),secrets,maxMoments:14});
  moment('Io Transfer Point');
  if (!await page.clickText('Request departure')) throw Error('Could not request departure');
  if (!await page.waitFor('globalThis.b5LastState?.pilots?.some(p=>p.account && !p.docked)',45000))
    throw Error('Io departure denied');
  moment('Undocked at Io');
  await botOn(page,true);
  await command('fly');
  const deadline = Date.now() + 180000;
  while (Date.now() < deadline) {
    last = (await command('report')).state;
    if (last.failed) throw Error(last.failed);
    if (last.node === 'leg' && last.pilot.distance < 5000) moment('Approaching the staging marker');
    if (last.node === 'line') moment('Fleet contact');
    if (last.events.includes('line:opening-shot')) moment('Opening shot');
    if (Object.values(last.volleys).some(v => v.from === 'fleet')) moment('White Stars engage');
    if (last.node === 'line' && last.elapsed >= 17) moment('Fleet movement without a mark');
    if (last.stage !== 'active' || !['leg','line'].includes(last.node) ||
      (last.node === 'line' && last.elapsed >= 26)) break;
    await sleep(250);
  }
  checks.check('Reached line from Io',start.node === 'leg' && labels.has('Fleet contact'));
  checks.check('No player mark',!last.marked);
  const speeds = Object.values(last.peaks).filter(row => row.group === 'fleet').map(row => row.speed);
  checks.check('Multiple White Stars accelerate above 100 m/s',speeds.filter(speed => speed > 100).length >= 2,speeds.join(', '));
  const volleys = Object.values(last.volleys);
  checks.check('White Stars fire on hostiles',volleys.some(v => v.from === 'fleet'));
  checks.check('Hostiles fire on White Stars',volleys.some(v => v.to === 'fleet' || v.to === 'flagship'));
  checks.check('No page errors',!page.errors.length,page.errors[0]);
} catch (error) {
  checks.check('Desktop movement flight',false,String(error.stack ?? error));
} finally {
  if (staging) {
    try { samples = (await command('stop')).outcome.result; }
    catch (error) { checks.check('Retrieve trajectory',false,error.message); }
  }
  if (film) {
    try { strips = await film.stop(); checks.check('Filmstrips captured',strips.length > 0); }
    catch (error) { checks.check('Filmstrip capture',false,error.message); }
  }
  staging?.stop();
  await checks.finish(page,join(outDir,'results.json'),{start,last,samples,strips});
}
