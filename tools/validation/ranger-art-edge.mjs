// Headless Edge check for the Ranger arc's four pictures: the briefing plate of each mission in Marcus Cole's venue offer and the success
// plate of each in the result dialog. Usage: node tools/validation/ranger-art-edge.mjs <port> [outDir] (port from your assigned range; default
// outDir .tmp/ranger-art). Staging host: ranger-art-host.mjs. Desktop 1280x720 only. Run it before and after a wiring change to compare.
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {BOT_HOOK, botOn} from './lib/bot.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/ranger-art');
const secrets = [], checks = createChecks(secrets);
let page, staging;
const artOf = (scope) => page.js(`(()=>{const i=document.querySelector(${JSON.stringify(scope + ' img')});if(!i)return null;const r=i.getBoundingClientRect();return {src:(i.currentSrc||i.src).replace(/^.*mission-art\\//,'').replace(/[?#].*$/,''),loaded:i.complete&&i.naturalWidth>0,natural:i.naturalWidth+'x'+i.naturalHeight,w:Math.round(r.width),h:Math.round(r.height)}})()`);
const top = () => page.js(`(()=>{for(const e of ['#portScroll','#serviceDesk'])document.querySelector(e)&&(document.querySelector(e).scrollTop=0);window.scrollTo(0,0)})()`);
try {
  page = await launchEdge({name: 'ranger-art', outDir, width: 1280, height: 720, hooks: [BOT_HOOK]});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/ranger-art-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  checks.check('joined', await page.js('true') && await joinAsPilot(page, staging.url, 'Art review'));
  await botOn(page, false);
  const dock = async () => {
    await staging.command('dock', {systemId: 'epsilon', siteId: 'station'});
    checks.check('docked at Babylon 5', await page.waitFor(`(()=>{const p=globalThis.b5LastState?.pilots?.find(p=>p.account);return !!p?.docked&&p.portId==='station'})()`, 20000));
    await sleep(1500);
  };
  // Opens the venue Marcus Cole stands in and his offer; returns the briefing plate shown.
  const brief = async (label, missionTitle) => {
    await dock();
    const services = await page.js(`[...document.querySelectorAll('#portServices button')].map(b=>b.dataset.service||'')`);
    let found = false;
    for (const service of services) {
      if (!service) continue;
      await page.js(`document.querySelector('#portServices button[data-service=${JSON.stringify(service)}]')?.click()`);
      await sleep(1100);
      found = await page.js(`(()=>{const b=[...document.querySelectorAll('.social-roster button, .social-figure')].find(x=>/Marcus/.test(x.innerText||x.dataset.name||''));if(!b)return false;b.click();return true})()`);
      if (found) break;
    }
    checks.check(label + ': Marcus Cole is in a venue', found);
    const plate = await page.waitForSelector('.social-plate', 10000, {visible: true});
    checks.check(label + ': his offer opens with a briefing plate', plate);
    await sleep(1800); await top(); await sleep(300);
    const title = await page.js(`document.querySelector('.social-plate-text')?.innerText ?? document.querySelector('.social-layout')?.innerText?.slice(0,200) ?? ''`);
    checks.check(label + ': the offer is ' + missionTitle, new RegExp(missionTitle, 'i').test(title ?? ''), JSON.stringify((title ?? '').slice(0, 120)));
    const art = await artOf('.social-plate');
    console.log(label, JSON.stringify(art));
    checks.check(label + ': plate picture loaded', !!art?.loaded, JSON.stringify(art));
    await page.shot(label);
    return art;
  };
  const result = async (label, cmd) => {
    const id = (await staging.command('result', cmd))?.outcome?.result;
    checks.check(label + ': result stored', !!id);
    checks.check(label + ': dialog opens', await page.waitFor(`document.querySelector('dialog#missionResult')?.open===true&&document.querySelector('dialog#missionResult').dataset.runId==='${id}'`, 20000));
    await sleep(1200);
    const art = await artOf('#missionResult .mission-art');
    console.log(label, JSON.stringify(art));
    checks.check(label + ': plate picture loaded', !!art?.loaded, JSON.stringify(art));
    const lay = await page.js(`(()=>{const d=document.querySelector('#missionResult'),a=d.querySelector('.mission-result-aside');return {dialogScroll:d.scrollHeight>d.clientHeight+1,asideScroll:!!a&&a.scrollHeight>a.clientHeight+1}})()`);
    checks.check(label + ': no dialog scrollbar, left column never scrolls', !lay.dialogScroll && !lay.asideScroll, JSON.stringify(lay));
    await page.shot(label);
    await page.click('#missionResult .mission-result-continue');
    checks.check(label + ': closes', await page.waitFor(`!document.querySelector('#missionResult').open`, 5000));
    return art;
  };
  const seen = {};
  await staging.command('unlock', {resolved: ['ch1-firing-line', 'ch1-mind-war', 'ch1-chrysalis', 'ch2-geometry', 'ch2-coming-of-shadows', 'ch2-twilight', 'ch3-severed-dreams']});
  await staging.command('year', {year: 2260});
  await staging.command('pull', {order: 6, ambition: 0});
  seen.quietBrief = await brief('01-quiet-cargo-brief', 'Quiet Cargo');
  seen.quietOutcome = await result('02-quiet-cargo-arrived', {missionId: 'ranger-quiet-cargo', steps: [['arrived', 'close']], epilogue: 'Tirrhan Ve reached Minbar with every trainee aboard.'});
  await staging.command('unlock', {resolved: ['ranger-quiet-cargo']});
  seen.watchBrief = await brief('03-long-watch-brief', 'The Long Watch');
  seen.watchOutcome = await result('04-long-watch-commission', {missionId: 'ranger-long-watch', steps: [['jump', 'commission']], epilogue: 'Both copies of the Rangers’ records reached the fleet.'});
  console.log('ART', JSON.stringify(seen));
  // After wiring, each card shows its own picture; before wiring they borrow ch3-shadow-dancing. Pass --expect-own to require the new files.
  if (process.argv.includes('--expect-own')) {
    // The build serves each file as <name>-<hash>.webp; the borrowed Shadow Dancing success plate was outcome-line.
    const name = (art) => (art?.src ?? '').replace(/^.*\//, '');
    checks.check('Quiet Cargo success shows its own picture', /^outcome-arrived-/.test(name(seen.quietOutcome)), name(seen.quietOutcome));
    checks.check('The Long Watch success shows its own picture', /^outcome-commission-/.test(name(seen.watchOutcome)), name(seen.watchOutcome));
    checks.check('the two briefing plates are different pictures', /^brief-/.test(name(seen.quietBrief)) && /^brief-/.test(name(seen.watchBrief)) && name(seen.quietBrief) !== name(seen.watchBrief), name(seen.quietBrief) + ' / ' + name(seen.watchBrief));
  }
} catch (error) {
  checks.check('script ran to the end', false, String(error?.stack ?? error).slice(0, 600));
}
try { await staging?.stop?.(); } catch {}
await checks.finish(page, 'results.json');
