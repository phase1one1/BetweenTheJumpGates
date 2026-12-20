// Desktop playthrough from Babylon 5 to settlement at Proxima. Only prior campaign
// eligibility and the pilot's starting fit and berth are staged.
// Usage: node tools/validation/proxima-flythrough-edge.mjs <port> [outDir] [loadout]
import {mkdirSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {BOT_HOOK, botInput, botOn, flyTo, gameState, sendMessage} from './lib/bot.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
import {startFilmstrip} from './lib/filmstrip.mjs';

const port = Number(process.argv[2]);
if (!Number.isInteger(port) || port < 3700 || port > 3790) throw Error('Use an assigned port in 3700–3790.');
const outDir = resolve(process.argv[3] ?? '.tmp/proxima-review');
const loadout = process.argv[4] ?? 'white-star-ranger';
mkdirSync(outDir, {recursive: true});
const secrets = [], checks = createChecks(secrets), notes = {loadout, moments: [], samples: []};
const fighterGroups = ['loyal', 'loyal-reinforcements', 'rescue-attackers'];
const distance = (a, b) => Math.hypot(a.x-b.x, a.y-b.y, a.z-b.z);
const clamp = value => Math.max(-1, Math.min(1, value));
const shipList = (report, group) => report?.groups?.[group]?.ships ?? [];
const ownPilot = state => state?.pilots?.find(pilot => pilot.account);
let page, staging, film, flight, lastReport, flying = false, start = Date.now();
let shots = 0;

function moment(label) {
  notes.moments.push({seconds: Math.round((Date.now()-start)/100)/10, label});
  film?.moment(label, {force: true});
  console.log(label);
}

function guidance(pilot, goal) {
  const x = goal.x-pilot.x, y = goal.y-pilot.y, z = goal.z-pilot.z;
  const raw = Math.atan2(x, z)-pilot.yaw;
  const yaw = Math.atan2(Math.sin(raw), Math.cos(raw));
  const pitch = Math.atan2(y, Math.hypot(x, z))-pilot.pitch;
  const sin = Math.sin(pilot.roll ?? 0), cos = Math.cos(pilot.roll ?? 0);
  return {angle: Math.hypot(yaw, pitch), turn: clamp(3*(yaw*cos-pitch*sin)), look: clamp(3*(pitch*cos+yaw*sin))};
}

function objectiveMarker(state) {
  const row = state?.missionSystem?.active;
  if (row?.position) return {x: row.position[0], y: row.position[1], z: row.position[2]};
  return state?.sites?.find(site => site.id === row?.siteId) ??
    state?.traffic?.find(ship => ship.id === row?.targetId);
}

function targetFor(pilot, report) {
  if (report?.node === 'blockade' && !report.events?.includes('blockade:fleet-returns-fire')) return null;
  const groups = report?.node === 'frigate' ? ['stray'] : fighterGroups;
  const cutter = shipList(report, 'rescue-cutter')[0];
  const ships = groups.flatMap(group => shipList(report, group))
    .filter(ship => ship.hostile && !ship.destroyed && !ship.disabled && !ship.departing && !ship.departed);
  return ships.filter(ship => !cutter || distance(pilot, ship) < 2400 || distance(cutter, ship) < 1700)
    .sort((a, b) => Number(b.target === cutter?.id)-Number(a.target === cutter?.id) || distance(a, pilot)-distance(b, pilot))[0];
}

async function flyBattle() {
  await botOn(page, true);
  let lastShot = 0;
  while (flying) {
    const state = await gameState(page), pilot = ownPilot(state);
    if (!pilot || pilot.hull <= 0 || pilot.docked || state.jump || state.hyper) { await sleep(220); continue; }
    const target = targetFor(pilot, lastReport);
    const cutter = shipList(lastReport, 'rescue-cutter')[0];
    const goal = target ?? (lastReport?.node === 'rescue' ? cutter : null) ?? objectiveMarker(state);
    const disable = lastReport?.node === 'frigate';
    let input = {brake: pilot.speed > 24};
    if (goal) {
      const range = distance(pilot, goal);
      const lead = target ? Math.min(1.4, range/1200) : 0;
      const aim = guidance(pilot, {x: goal.x+(goal.vx ?? 0)*lead, y: goal.y+(goal.vy ?? 0)*lead, z: goal.z+(goal.vz ?? 0)*lead});
      const hold = disable ? 1150 : target ? 650 : 430;
      const fire = !!target && range < (disable ? 1700 : 1350) && aim.angle < (disable ? .11 : .13) &&
        (!disable || Date.now()-lastShot > 190);
      if (fire) { lastShot = Date.now(); shots++; }
      input = {turn: aim.turn, look: aim.look, thrust: range > hold+170 && aim.angle < .65 ? 1 : 0,
        brake: range < hold && pilot.speed > 35, fire, kinetic: fire && !disable, pdTarget: target ? 'traffic:'+target.id : ''};
    }
    await botInput(page, input);
    await sleep(90);
  }
}

async function report() {
  const result = await staging.command('report', {}, 8000);
  if (!result.outcome.ok) throw Error(result.outcome.error);
  return result.state;
}

async function clickWhen(selector, label) {
  if (!await page.waitForSelector(selector, 20000, {visible: true}) || !await page.click(selector)) {
    throw Error('Could not open '+label);
  }
}

async function openBriefing() {
  await clickWhen('#portServices button[data-service="bar"]', 'the Zócalo');
  const accept = '[data-mission-control="side-proxima:accept:side-proxima"]';
  const go = '[data-mission-control$=":choice:go"]';
  if (!await page.waitForSelector(accept+', '+go, 1500, {visible: true})) {
    if (!await page.clickText('Susan Ivanova')) throw Error('Ivanova is not in the Zócalo');
  }
  if (!await page.waitForSelector(accept+', '+go, 15000, {visible: true})) throw Error('Ivanova did not offer 4.2');
  moment('Ivanova briefs the Proxima operation');
  await page.shot('ivanova-briefing');
  if (!await page.clickText('Fly to Proxima')) await clickWhen(accept+', '+go, 'mission acceptance');
  if (await page.waitForSelector(go, 1500, {visible: true})) {
    await page.click(go);
  }
}

async function flyToProxima() {
  if (!await page.clickText('Request departure')) throw Error('Could not request departure');
  if (!await page.waitFor('globalThis.b5LastState?.pilots?.some(p => p.account && !p.docked)', 45000)) throw Error('Babylon 5 did not clear departure');
  moment('Departed Babylon 5');
  await sendMessage(page, 'plotCourse', {destination: 'proxima'});
  if (!await page.waitFor('globalThis.b5LastState?.systemId === "proxima"', 240000)) throw Error('Course did not reach Proxima');
  await page.mouseClick(630, 490);
  moment('Jumped into Proxima');
}

function groupDestroyed(snapshot, group) {
  return shipList(snapshot, group).some(ship => ship.destroyed) ||
    Object.values(snapshot?.groups?.[group]?.outcomes ?? {}).some(outcome => outcome.destroyed);
}

try {
  const root = await buildClient(join(outDir, 'client'));
  page = await launchEdge({name: 'proxima', outDir, width: 1280, height: 720, reducedMotion: false, hooks: [BOT_HOOK]});
  staging = await startStagingHost({script: 'tools/validation/proxima-flythrough-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  if (!await joinAsPilot(page, staging.url, 'Proxima review', {focus: false})) throw Error('Could not join the disposable host');
  const seeded = await staging.command('seed', {loadout});
  if (!seeded.outcome.ok) throw Error(seeded.outcome.error);
  film = await startFilmstrip(page, {outDir: join(outDir, 'filmstrips'), secrets, maxMoments: 24});
  await openBriefing();
  await flyToProxima();
  flying = true;
  let flightError;
  flight = flyBattle().catch(error => { flightError = error; });
  let previousNode, lastSample = 0, checkedSurrender = false;
  let firstFighters = false, secondFighters = false, cutterAppeared = false, sawLosses = false;
  const eventLabels = {
    'blockade:stand-down-hail': 'Sheridan offers the blockade a peaceful exit',
    'blockade:heracles-opens-fire': 'Heracles opens fire',
    'blockade:white-star-crippled': 'The crippled White Star drifts into Pollux',
    'rescue:alpha-pickup': 'Mercy Bell recovers the Alpha pod',
    'rescue:earthforce-pickup': 'Mercy Bell recovers the Earthforce pod'
  };
  const events = new Set();
  const deadline = Date.now()+290000;
  while (Date.now() < deadline) {
    if (flightError) throw flightError;
    lastReport = await report();
    if (!lastReport) continue;
    const {node} = lastReport;
    if (previousNode !== node) { moment('Objective changed to '+node); previousNode = node; }
    if (Date.now()-lastSample > 2000) {
      notes.samples.push(lastReport);
      lastSample = Date.now();
    }
    for (const id of lastReport.events ?? []) {
      if (events.has(id)) continue;
      events.add(id);
      if (eventLabels[id]) moment(eventLabels[id]);
    }
    if (!firstFighters && shipList(lastReport, 'loyal').length) { firstFighters = true; moment('First loyalist fighters launch'); }
    if (!secondFighters && shipList(lastReport, 'loyal-reinforcements').length) { secondFighters = true; moment('Loyalist reinforcements launch'); }
    if (!cutterAppeared && shipList(lastReport, 'rescue-cutter').length) { cutterAppeared = true; moment('Mercy Bell begins the rescue'); }
    if (!sawLosses && groupDestroyed(lastReport, 'pollux') && groupDestroyed(lastReport, 'whitestar-hit')) {
      sawLosses = true;
      moment('Pollux and the crippled White Star are lost');
    }
    if (node === 'surrender' && !checkedSurrender) {
      try {
        await clickWhen('.mission-hail [data-mission-control$=":choice:accept"]', 'Marrow Point’s surrender');
        await sleep(1200);
        lastReport = await report();
        checkedSurrender = lastReport?.flags?.['side.proxima'] === 'surrendered';
        if (!checkedSurrender) throw Error(lastReport?.notice || 'the surrender response did not advance');
        moment('Marrow Point’s surrender accepted');
      } catch (error) {
        moment('Surrender response stalled');
        throw error;
      }
    }
    if (node === 'colony' || node === 'welcome' || lastReport.stage !== 'active' || lastReport.pilot?.hull <= 0) break;
  }

  flying = false;
  await flight;
  flight = null;
  const flags = lastReport?.flags;
  checks.check('two fighter launches and canon losses', firstFighters && secondFighters && sawLosses);
  checks.check('rescue cutter recovered a pod', cutterAppeared &&
    (events.has('rescue:alpha-pickup') || events.has('rescue:earthforce-pickup')));
  checks.check('player fired and accepted surrender', shots > 0 && checkedSurrender && flags?.['side.proxima'] === 'surrendered', String(shots));
  if (lastReport?.node === 'colony') {
    if (!await flyTo(page, state => state.sites.find(site => site.id === 'proxima-port'), 145000)) throw Error('Could not reach Proxima’s berth');
    await botInput(page, {interact: true});
    if (!await page.waitFor('globalThis.b5LastState?.pilots?.some(p => p.account && p.docked && p.portId === "proxima-port")', 25000)) {
      throw Error('Could not dock at Proxima');
    }
    moment('Docked at Proxima for the debrief');
    await page.shot('proxima-debrief');
    await clickWhen('#missionDock [data-mission-control$=":choice:done"], #missionDock [data-mission-control$="-tally"]', 'the Proxima debrief');
  }
  for (let i = 0; i < 12 && lastReport?.stage === 'active'; i++) lastReport = await report();
  checks.check('mission settled successfully', lastReport?.stage === 'success', lastReport?.stage+' / '+lastReport?.node);
  if (lastReport?.stage === 'success') moment('Proxima settlement confirmed');
  checks.check('no page errors', !page.errors.length, page.errors[0]);
} catch (error) {
  checks.check('desktop playthrough', false, String(error.stack ?? error));
} finally {
  flying = false;
  await flight?.catch(() => {});
  await film?.stop().catch(() => {});
  staging?.stop();
  writeFileSync(join(outDir, 'notes.json'), JSON.stringify({...notes, lastReport, shots}, null, 2));
}
if (page) await checks.finish(page, 'results.json');
else process.exitCode = 1;
