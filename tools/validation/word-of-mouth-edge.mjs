// Headless Edge check: word of mouth (docs/plans/word-of-mouth.md), chapter 1, at 1280x720 on the chapter staging host with real content.
// One pilot does what a player would: sees a locked answer, leaves, asks around, comes back and uses it; settles two conflicting
// accounts at a gate; tells people things; finishes the missing-ships page; and reads it all in the Journal.
// Usage: node tools/validation/word-of-mouth-edge.mjs <port> [outDir]
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {BOT_HOOK} from './lib/bot.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
import {chapterSteps} from './lib/chapter.mjs';
import {startFilmstrip} from './lib/filmstrip.mjs';
import {piece, wordSteps} from './lib/word.mjs';

const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/word-of-mouth');
const secrets = [], checks = createChecks(secrets), {check} = checks;
let page, staging;
const q = JSON.stringify;
try {
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/chapter-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control'), timeoutMs: 240000});
  secrets.push(...staging.secrets);
  page = await launchEdge({name: 'word-of-mouth', outDir, width: 1280, height: 720, hooks: [BOT_HOOK]});
  const c = chapterSteps(page, staging, checks);
  check('joined', await joinAsPilot(page, staging.url, 'Word of mouth'));

  const {bar, talk, press, says, hear, tell, journal} = wordSteps(page, c, checks);
  const choice = (id) => page.js(`(()=>{const b=document.querySelector('#missionDock [data-mission-control$=":choice:${id}"]');return b&&{disabled:b.disabled,card:(b.closest('.mission-choice')??b.parentElement).innerText};})()`);
  const leaveFor = (systemId, siteId) => c.dock(systemId, siteId);

  // ---- 1. Babylon 5: the regular explains the station; 1.1 starts ----
  await c.dock('epsilon', 'station');
  await bar();
  await talk('Sera Imani');
  check('primer is offered', await press('.social-word-primer', 'What’s this station actually for?') && await says('“Talking.'));
  await page.js(`document.querySelector('.social-word-answer')?.scrollIntoView({block:'center'})`);
  await sleep(300);
  await page.shot('01-primer-station');
  await page.js(`document.querySelector('.social-close')?.click()`);
  await c.approach({missionId: 'ch1-firing-line', by: 'Mara Venn', approach: 'person'});
  check('1.1 accepted in the venue', await page.click('[data-mission-control="ch1-firing-line:accept:ch1-firing-line"]'));
  await sleep(1500);
  if (await page.js(`!!document.querySelector('#missionDock [data-mission-control$=":choice:carry"]')`)) await c.choose('carry'); // Accept may already have answered it

  // ---- 2. New Harbor: the third answer is locked and says where to ask ----
  await leaveFor('new_harbor', 'harbor');
  await c.sceneHas(['truth', 'company', 'casting'], '1.1 report shows three answers');
  let row = await choice('casting');
  check('the third answer is locked with a hint', row?.disabled && /Vega Drillworks/.test(row.card), JSON.stringify(row));
  await page.js(`document.querySelector('#missionDock [data-mission-control$=":choice:casting"]')?.scrollIntoView({block:'center'})`);
  await sleep(300);
  await page.shot('02-locked-answer');
  await bar();
  await hear('sealed-crates');

  // ---- 3. Vega: ask about the wheel ----
  await leaveFor('meridian_spur', 'spur');
  await bar();
  await hear('casting-fault', '03-hear-why');
  check('tip question answers', await press('.social-word-ask', 'Anything worth my time out there?') && await page.waitFor(`(()=>{const t=document.querySelector('.social-word-answer p')?.innerText??'';return t.length>15&&!/[{}]/.test(t);})()`, 8000));
  await page.shot('04-tip');
  await journal('05-journal-early', [piece('casting-fault').note, piece('sealed-crates').note]);

  // ---- 4. Back to New Harbor: the answer is open ----
  await leaveFor('new_harbor', 'harbor');
  await page.waitForSelector('#missionDock .mission-scene-card', 15000, {visible: true});
  row = await choice('casting');
  check('the third answer is open', row && !row.disabled, JSON.stringify(row));
  await page.js(`document.querySelector('#missionDock [data-mission-control$=":choice:casting"]')?.scrollIntoView({block:'center'})`);
  await sleep(300);
  await page.shot('06-open-answer');
  await c.choose('casting');
  await c.stage('finish');
  await c.dock('epsilon', 'station', '1.1 back at Babylon 5');
  row = await choice('receipt');
  check('the bond receipt answer is open', row && !row.disabled, JSON.stringify(row));
  await c.choose('receipt');
  const r11 = await c.result('1.1');
  await c.shot('07-result');
  await c.closeResult();
  const flags = (await c.status())?.flags ?? {};
  check('1.1 keeps the old flags and adds the new ones', flags['ch1.report'] === true && flags['ch1.reportCasting'] === true && flags['ch1.raiderLog'] === 'garibaldi' && flags['ch1.bondReceipt'] === true, q(flags));
  await bar();
  await talk('Sera Imani');
  check('the regular has heard what you did', /bonded shed/.test(await c.text('.social-dialogue') ?? ''), r11.slice(0, 200));
  await page.shot('08-reaction');

  // ---- 5. Conflicting accounts, settled at the Beta Hydri gate ----
  await leaveFor('vesari_gate', 'vesari_gate-port');
  await bar();
  await hear('ragesh-seized');
  await leaveFor('kar_desh_belt', 'kar_desh_belt-port');
  await bar();
  await hear('ragesh-invited');
  await journal('09-journal-two-stories', ['Two stories', 'Beta Hydri']);
  const gate = (await staging.command('gateOf', {systemId: 'vesari_gate'}))?.outcome?.result;
  check('gate position known', !!gate, q(gate));
  // The recorder captures at half scale and would shrink ordinary screenshots, so it runs only for the flight.
  const film = await startFilmstrip(page, {outDir: join(outDir, 'filmstrips'), secrets});
  film.moment('arriving at the recorder gate');
  await staging.command('point', {systemId: 'vesari_gate', position: [gate.x + 500, gate.y, gate.z - 400]});
  const recorder = await page.waitFor(`/Grain lighter Corvena/.test(document.body.innerText)`, 25000);
  check('the gate recorder answers with a hail', recorder);
  await film.moment('recorder read');
  await film.stop();
  await page.shot('10-recorder-hail');

  // ---- 6. Telling: a choice with a price ----
  await leaveFor('copper_exchange', 'copper_exchange-port');
  await bar();
  await hear('down-below-clinic', '11-careful');
  await leaveFor('epsilon', 'station');
  await bar();
  await talk('Morden');
  const morden = await page.js(`document.querySelector('.social-word-tell')?.innerText ?? null`);
  check('Morden’s card states the cost', /Cost\s+.*Psi Corps/s.test(morden ?? ''), morden);
  await page.js(`document.querySelector('.social-word-tell')?.scrollIntoView({block:'center'})`);
  await sleep(300);
  await page.shot('12-cost-shown');
  await page.js(`document.querySelector('.social-close')?.click()`);
  await tell('Give Garibaldi the gate record', 'Michael Garibaldi', '13-tell');
  await page.js(`document.querySelector('.social-close')?.click()`);

  // ---- 7. The missing ships ----
  await leaveFor('epsilon', 'surface');
  await bar();
  await hear('second-signal');
  await leaveFor('riftwatch', 'riftwatch-port');
  await bar();
  await hear('covered-star');
  await leaveFor('wayfarer', 'wayfarer-port');
  await bar();
  await hear('missing-pilot');
  await journal('14-journal-thread', ['The missing ships', 'You have the whole of it']);
  await leaveFor('epsilon', 'station');
  await bar();
  await page.js(`document.querySelector(".social-close")?.click()`);
  await talk("Morden");
  await page.js(`document.querySelector(".social-word-tells")?.scrollIntoView({block:"center"})`);
  await sleep(300);
  await page.shot("15-thread-morden");
  await page.js(`document.querySelector(".social-close")?.click()`);
  await tell('Give Garibaldi all three reports', 'Michael Garibaldi', '15-thread');
  check('only the latest reply is shown', await page.js(`document.querySelectorAll('.social-word-reply').length`) === 1);
  const last = await journal('16-journal-final', ['Who’s who']);
  check('no raw ids or placeholders in the Journal', !/undefined|\[object|[{}]|_port|casting-fault/.test(last), last.slice(0, 600));
  check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) {
  check('script ran to the end', false, String(error?.stack ?? error));
  try { await page?.shot('error'); } catch {}
} finally {
  try { await staging?.stop(); }
  finally {
    if (page) await checks.finish(page, join(outDir, 'results.json'));
    else process.exitCode = 1;
  }
}
