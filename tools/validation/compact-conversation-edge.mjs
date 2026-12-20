// Headless Edge check: compact scenes as conversations (owner 2026-11-29) on a staging host with the real content.
// One pilot, chapter 2 played, pull 12: Kosh and Morden each want a word. The check signs the Vorlon compact (scene opens directly, "Not yet"
// closes with a line inline, signing shows the consequence card), reads "Your compact" and the star chart mark, breaks the compact, signs the
// Shadow compact and checks its panel and spent-break topic. Usage: node tools/validation/compact-conversation-edge.mjs <port> [outDir]
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/compact-conversation');
const secrets = [], checks = createChecks(secrets);
let page, staging;
const text = (selector) => page.js(`document.querySelector(${JSON.stringify(selector)})?.innerText ?? null`);
const clickIn = (selector, label) => page.js(`(()=>{const b=[...document.querySelectorAll(${JSON.stringify(selector)})].find(b=>b.innerText.trim().startsWith(${JSON.stringify(label)}));b?.click();return !!b;})()`);
const roster = (name) => clickIn('.social-roster button', name);
try {
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/compact-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control'), timeoutMs: 240000});
  secrets.push(...staging.secrets);
  page = await launchEdge({name: 'compact-conversation', outDir, width: 1280, height: 720});
  const shot = (name) => page.shot('d-' + name);
  checks.check('joined', await joinAsPilot(page, staging.url, 'Compact check'));
  for (let attempt = 0; attempt < 5; attempt++) {
    await staging.command('chapter', {resolved: ['ch1-firing-line', 'ch1-mind-war', 'ch1-chrysalis', 'side-foundry', 'side-elder', 'ch2-geometry', 'ch2-coming-of-shadows', 'ch2-twilight'], year: 2260, zones: ['blue', 'red'], pull: {order: 12, ambition: 12}});
    const seen = (await staging.command('status', {}))?.state;
    if (seen?.pull?.order === 12 && seen.year === 2260) break;
    await sleep(2000);
  }
  for (let attempt = 0; attempt < 4; attempt++) {
    await staging.command('dock', {systemId: 'epsilon', siteId: 'station'});
    if (await page.waitFor(`!!globalThis.b5LastState?.pilots?.find(p=>p.account)?.docked`, 15000)) break;
  }
  await sleep(1500);
  await page.js(`document.querySelector('#portServices [data-service="bar"]')?.click()`);
  checks.check('bar open', await page.waitForSelector('.social-roster', 10000, {visible: true}));
  await page.waitFor(`[...document.querySelectorAll('.social-roster button.wants-word')].some(b=>b.innerText.includes('Kosh'))`, 15000);
  await page.js(`document.querySelector('.social-approach [data-venue-control="not-now"]')?.click()`);
  await sleep(300);
  await shot('01-bar-wants-a-word');

  // ---- Kosh: the scene opens directly ----
  await roster('Kosh');
  await sleep(2500);
  checks.check('Kosh: the scene opens inline, no briefing card, no Accept and track', await page.waitForSelector('.social-conversation .mission-actions button', 15000, {visible: true})
    && !(await page.js(`!!document.querySelector('.social-offers .mission-offer')`)) && !/Accept and track/.test(await text('.social-dialogue') ?? ''));
  checks.check('Kosh: not listed as active work in the Journal', !/Who are you\?/.test(await page.js(`(()=>{const d=document.querySelector('#campaignJournal');const was=d.open;d.show?.();return d.innerText;})()`) ?? ''));
  await page.js(`document.querySelector('#campaignJournal')?.close()`);
  await shot('02-kosh-scene');
  await clickIn('.social-conversation .mission-actions button', 'Not yet');
  checks.check('Not yet: the closing line shows inline, no result screen', await page.waitFor(`/We are patient/i.test(document.querySelector('.social-conversation')?.innerText??'')`, 15000) && !(await page.js(`document.querySelector('#missionResult')?.open`)));
  await shot('03-not-yet-inline');
  await sleep(1800);
  await roster('Kosh');
  await page.waitForSelector('.social-conversation .mission-actions button', 15000, {visible: true});
  await clickIn('.social-conversation .mission-actions button', 'Sign the Vorlon compact');
  checks.check('signing shows the Compact signed card', await page.waitFor(`/Compact signed/i.test(document.querySelector('#missionResult')?.innerText??'')`, 20000));
  const card = await text('#missionResult');
  checks.check('the card names the road, the gear, the fit and never says Mission complete or credits', /Vorlon Homeworld/.test(card) && /Harmonic crystal core/.test(card) && !/Mission complete|\+0 cr|Credits/.test(card), card.slice(0, 500));
  await shot('04-compact-signed-card');
  await page.js(`document.querySelector('.mission-result-continue')?.click()`);
  await sleep(600);

  // ---- Your compact (Pilot screen) and the star chart ----
  await page.js(`document.querySelector('#openPilotInfo')?.click()`);
  await page.waitForSelector('[data-compact-panel]', 10000);
  await page.js(`document.querySelector('[data-compact-panel]')?.scrollIntoView({block:'start'})`);
  await sleep(500);
  const panel = await text('[data-compact-panel]');
  checks.check('Your compact: road, equipment, fit, expectations, break cost and a Plot course button', /Valen.s Passage/.test(panel) && /Vorlon fighter/.test(panel) && /Shadow Dancing/.test(panel) && /only once/.test(panel) && /Plot course to Vorlon Homeworld/.test(panel), panel.slice(0, 400));
  await shot('05-your-compact-vorlon');
  await page.js(`document.querySelector('#pilotInformation')?.close()`);
  await page.js(`document.querySelector('#openAtlas')?.click()`);
  await sleep(1200);
  await shot('06-star-chart');
  await page.js(`document.querySelector('#atlas')?.close?.();document.querySelectorAll('dialog[open]').forEach(d=>d.close())`);

  // ---- Held compact: no badge, About the compact ----
  await sleep(500);
  const kosh = await page.js(`[...document.querySelectorAll('.social-roster button')].find(b=>b.innerText.includes('Kosh'))?.className`);
  checks.check('held: Kosh is not marked "wants a word"', !/wants-word/.test(kosh ?? ''), kosh);
  await roster('Kosh');
  await page.waitFor(`!!document.querySelector('[data-venue-control="about-compact"]')`, 10000);
  checks.check('held: no scene opened by itself', !(await page.js(`!!document.querySelector('.social-conversation .mission-actions button')`)));
  await page.js(`document.querySelector('[data-venue-control="about-compact"]')?.click()`);
  await sleep(300);
  await shot('07-about-the-compact');
  await clickIn('.social-topic-actions button', 'Break the compact');
  await page.waitForSelector('.social-conversation .mission-actions button', 15000, {visible: true});
  await clickIn('.social-conversation .mission-actions button', 'Never mind');
  checks.check('Keep closes the choice and shows the reply inline', await page.waitFor(`/compact stands/i.test(document.querySelector('.social-conversation')?.innerText??'') && !document.querySelector('.social-conversation .mission-actions button') && !document.querySelector('#missionResult')?.open`, 15000));
  await shot('12-keep-inline');
  // Let the venue's converse debounce expire before reopening the same break offer.
  await sleep(1600);
  await roster('Kosh');
  await page.waitForSelector('[data-venue-control="about-compact"]', 10000);
  await page.click('[data-venue-control="about-compact"]');
  await clickIn('.social-topic-actions button', 'Break the compact');
  await page.waitForSelector('.social-conversation .mission-actions button', 15000, {visible: true});
  await shot('08-break-scene');
  await clickIn('.social-conversation .mission-actions button', 'Break the compact');
  checks.check('breaking shows the Compact broken card', await page.waitFor(`/Compact broken/i.test(document.querySelector('#missionResult')?.innerText??'')`, 20000));
  await shot('09-compact-broken-card');
  await page.js(`document.querySelector('.mission-result-continue')?.click()`);
  await sleep(1800);

  // ---- Morden: sign the Shadow compact after the one permitted break ----
  await roster('Morden');
  await page.waitForSelector('.social-conversation .mission-actions button', 15000, {visible: true});
  await clickIn('.social-conversation .mission-actions button', 'Sign with');
  checks.check('Shadow compact signed card', await page.waitFor(`/Compact signed/i.test(document.querySelector('#missionResult')?.innerText??'')&&/Z.ha.dum/.test(document.querySelector('#missionResult')?.innerText??'')`, 20000));
  await shot('10-shadow-signed-card');
  await page.js(`document.querySelector('.mission-result-continue')?.click()`);
  await sleep(1800);
  await roster('Morden');
  await page.waitFor(`!!document.querySelector('[data-venue-control="about-compact"]')`, 10000);
  const morden = await page.js(`[...document.querySelectorAll('.social-roster button')].find(b=>b.innerText.includes('Morden'))?.className`);
  checks.check('held Shadow compact: Morden has no permanent wants-a-word badge', !/wants-word/.test(morden ?? ''), morden);
  await page.js(`document.querySelector('[data-venue-control="about-compact"]')?.click()`);
  await sleep(300);
  await shot('11-morden-held-about');
  const spent = await text('.social-topic-actions');
  checks.check('Spent break: About still offers Your compact', /Your compact/i.test(spent ?? ''), spent);
  checks.check('Spent break: no second break is offered', !/Break the compact/i.test(spent ?? ''), spent);
  await page.js(`document.querySelector('#openPilotInfo')?.click()`);
  await page.waitForSelector('[data-compact-panel]', 10000);
  await page.js(`document.querySelector('[data-compact-panel]')?.scrollIntoView({block:'start'})`);
  await sleep(500);
  const shadow = await text('[data-compact-panel]');
  checks.check('Shadow panel names the route, equipment and fit', /Sigma 957/.test(shadow??'')&&/Veil phase drive/.test(shadow??'')&&/Leverage/i.test(shadow??''), shadow);
  checks.check('Shadow panel reflects the spent break', /You already broke a compact/.test(shadow??'')&&!/Speak to Morden/.test(shadow??''), shadow);
  await shot('13-your-compact-shadow');
  const st = (await staging.command('status', {}))?.state;
  checks.check('state: shadow compact held, broken once, credits unchanged', st?.patrons?.compact === 'shadow' && st.patrons.broken === true && st.credits === 120, JSON.stringify(st));
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) {
  checks.check('script ran to the end', false, String(error?.stack ?? error));
  try { await page?.shot('d-error'); } catch {}
} finally {
  try { await staging?.stop(); }
  finally {
    if (page) await checks.finish(page, join(outDir,'results.json'));
    else process.exitCode = 1;
  }
}
