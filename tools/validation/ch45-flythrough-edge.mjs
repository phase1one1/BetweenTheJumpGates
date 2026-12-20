// Real-build flythrough of a chapter 4/5 battle node, recorded with the 1 fps filmstrip (lib/filmstrip.mjs). Windows Node, headless Edge 1280x720.
// A real staging host (ch45-flythrough-host.mjs) accepts the real mission and answers every earlier node through the real orders; the pilot
// (white-star-ranger fit, Ace record) starts undocked at the gate of the node before the target, and a CLIENT bot (lib/bot.mjs) flies it:
// it steers only by the objective marker the HUD shows, and once hostile ships exist it selects the nearest one of the node's designation
// groups (input pdTarget, the client's selected contact), keeps it in front of the nose at 900-1600 m to hold the designation lock, and fires.
//
//   node tools/validation/ch45-flythrough-edge.mjs --mission ch5-ragged-edge --node raid --port 3710 [--out .tmp/ch45-fly/raid] [--client <built dir>] [--seconds 300]
//
// Filmstrip moments: start, node change, objective change, hostiles appear (with range), first contact, lock building, marked, rangers engage, end.
// Output (under --out): filmstrips/*.jpg + index.html, notes.json (2 s samples + summary), results.json. Needs ports <port> and <port>+9.
import {join, resolve} from 'node:path';
import {existsSync, mkdirSync, writeFileSync} from 'node:fs';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {BOT_HOOK, botInput, botOn, gameState} from './lib/bot.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
import {startFilmstrip} from './lib/filmstrip.mjs';

const arg = (name, fallback) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : fallback; };
const missionId = arg('mission'), nodeId = arg('node'), port = Number(arg('port'));
if (!missionId || !nodeId || !(port >= 3700 && port <= 3799)) throw new Error('Pass --mission <id> --node <nodeId> --port 3700-3799.');
const outDir = resolve(arg('out', `.tmp/ch45-fly/${missionId}-${nodeId}`)), maxSeconds = Number(arg('seconds', 300));
mkdirSync(outDir, {recursive: true});
const secrets = [], checks = createChecks(secrets), c = checks.check;
const clientDir = arg('client') ? resolve(arg('client')) : null;
const root = clientDir && existsSync(join(clientDir, 'index.html')) ? clientDir : await buildClient(join(outDir, 'client'));
const page = await launchEdge({name: 'ch45', outDir, width: 1280, height: 720, hooks: [BOT_HOOK]});
let staging = null, film = null;
const notes = {missionId, nodeId, samples: [], events: []}, dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mark = (label) => { notes.events.push({t: +((Date.now() - T0) / 1000).toFixed(1), label}); film?.moment(label, {force: true}); };
let T0 = Date.now(), latest = null, running = true;

// The objective marker the HUD shows: the active mission row's position, else its site, else the target ship.
const markerOf = (st) => {
  const a = st.missionSystem?.active;
  if (!a || ['choice', 'wait'].includes(a.objectiveType)) return null;
  if (a.position) return {x: a.position[0], y: a.position[1], z: a.position[2]};
  const site = a.siteId && st.sites?.find((s) => s.id === a.siteId);
  if (site) return site;
  return (a.targetId && st.traffic?.find((t) => t.id === a.targetId)) || null;
};
const aimInput = (me, goal) => {
  const x = goal.x - me.x, y = goal.y - me.y, z = goal.z - me.z;
  const v = Math.atan2(x, z) - me.yaw, yaw = Math.atan2(Math.sin(v), Math.cos(v)), pitch = Math.atan2(y, Math.hypot(x, z)) - me.pitch;
  const cs = Math.cos(me.roll || 0), sn = Math.sin(me.roll || 0);
  return {yaw, pitch, range: Math.hypot(x, y, z), turn: clamp(yaw * 2.6 * cs - pitch * 3 * sn, -1, 1), look: clamp(pitch * 3 * cs + yaw * 2.6 * sn, -1, 1)};
};
// Hostile ships of the node that are alive (host report), nearest designation-group ship first.
const hostilesOf = (rep) => Object.entries(rep?.groups ?? {}).flatMap(([group, ships]) => ships.filter((s) => s.hostile && !s.dead && !s.off).map((s) => ({...s, group})));

async function botLoop() {
  let seq = Math.floor(Date.now() % 1e9), mode = '', lastObjective = null, deadNoted = false;
  await botOn(page, true);
  while (running) {
    const st = await gameState(page), me = st?.pilots.find((p) => p.account);
    if (!me || me.docked || me.jump) { await sleep(200); continue; }
    const rep = latest, hostiles = hostilesOf(rep), live = [];
    for (const h of hostiles) { const row = st.traffic?.find((t) => t.id === h.id); if (row) live.push({...h, ...row, d: dist(me, row)}); }
    const prefer = new Set(rep?.designation?.groups ?? []);
    live.sort((a, b) => (prefer.has(b.group) - prefer.has(a.group)) || a.d - b.d);
    const objective = st.missionSystem?.active?.objectiveType ?? null;
    if (objective !== lastObjective) { if (lastObjective !== null) mark('objective change ' + lastObjective + ' to ' + objective); lastObjective = objective; }
    let input;
    // Lock first, then hunt: stand off from a designation-group ship (lock range 2500, nose within 60 degrees), hold it until it is marked
    // (a marked ship has mark > 0 in the report), then shoot the nearest fighter; never close on a warship.
    const designated = live.filter((t) => prefer.has(t.group)), fighters = live.filter((t) => !prefer.has(t.group) && t.d < 2500);
    const marked = designated.some((t) => t.mark > 4);
    const target = (marked && fighters[0]) || designated.find((t) => t.d < 7000) || live.find((t) => t.d < 7000);
    if (me.hull <= 0) { if (!deadNoted) { deadNoted = true; mark('PILOT DESTROYED (hull 0)'); } await sleep(300); continue; }
    if (target) {
      const aim = aimInput(me, target), isDes = prefer.has(target.group), stand = isDes ? 2000 : 900;
      const fireOk = !isDes && aim.range < 1500 && Math.abs(aim.yaw) < .3 && Math.abs(aim.pitch) < .3;
      mode = isDes ? 'hold-lock' : 'hunt';
      input = {turn: aim.turn, look: aim.look, thrust: aim.range > stand + 300 && Math.hypot(aim.yaw, aim.pitch) < .8 ? 1 : 0, brake: aim.range < stand - 300 || me.speed > 260 && aim.range < stand + 700,
        fire: fireOk, kinetic: fireOk, pdTarget: 'traffic:' + target.id};
    } else {
      const goal = markerOf(st); mode = goal ? 'marker' : 'idle';
      if (goal) { const aim = aimInput(me, goal); input = {turn: aim.turn, look: aim.look, thrust: Math.hypot(aim.yaw, aim.pitch) > .6 ? .3 : 1}; }
      else input = {brake: me.speed > 30};
    }
    botState = {mode, target: target?.id ?? null, range: target ? Math.round(target.d) : null};
    await botInput(page, {seq: ++seq, ...input});
    await sleep(80);
  }
}
let botState = {};

try {
  staging = await startStagingHost({script: 'tools/validation/ch45-flythrough-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  film = await startFilmstrip(page, {outDir: join(outDir, 'filmstrips'), secrets, maxMoments: 40});
  c('joined', await joinAsPilot(page, staging.url, 'Fly check', {focus: false}));
  const r = await staging.command('stage', {missionId, nodeId});
  c('staged ' + missionId + '/' + nodeId, r.outcome.ok, JSON.stringify(r.outcome));
  if (!r.outcome.ok) throw new Error('staging failed');
  latest = r.state; T0 = Date.now(); await sleep(1500);
  const entryNode = latest.node;
  c('pilot flies a white-star-ranger', latest.pilot?.loadout === 'white-star-ranger', latest.pilot?.loadout);
  await mark('start: undocked at the gate, node ' + entryNode);
  const loop = botLoop();
  let sawNode = false, hostilesSeen = false, contact = false, lockSeen = false, markSeen = false, rangersOn = null, maxHostileRange = 0, lastNode = entryNode, endedAt = null, nodeT0 = null;
  const rangersTargets = new Set(), hostileHulls = {};
  while (Date.now() - T0 < (maxSeconds + 200) * 1000) {
    await sleep(700);
    const rep = (await staging.command('report', {}, 8000).catch(() => null))?.state; if (!rep) continue; latest = rep;
    const t = +((Date.now() - T0) / 1000).toFixed(1), st = await gameState(page), me = st?.pilots.find((p) => p.account), hostiles = hostilesOf(rep);
    if (rep.node !== lastNode) { await mark('node change ' + lastNode + ' to ' + rep.node); lastNode = rep.node; }
    if (rep.node === nodeId) { sawNode ||= true; nodeT0 ??= t; }
    const near = me && hostiles.length ? Math.min(...hostiles.map((h) => dist(rep.pilot, h))) : null;
    if (sawNode && hostiles.length && !hostilesSeen) { hostilesSeen = true; maxHostileRange = Math.round(near); await mark('hostiles appear at ' + Math.round(near) + ' m'); }
    if (sawNode && near !== null && near < 2500 && !contact) { contact = true; await mark('first contact at ' + Math.round(near) + ' m'); }
    if (rep.lock && !lockSeen) { lockSeen = true; await mark('designation lock building'); }
    if (rep.marks?.length && !markSeen) { markSeen = true; await mark('marked: ' + rep.marks.map((m) => m.id).join(',')); }
    const hostileIds = new Map(hostiles.map((h) => [h.id, h]));
    const friends = Object.entries(rep.groups).flatMap(([g, ships]) => ships.filter((s) => !s.hostile && !s.dead && s.hull === 'white-star').map((s) => ({...s, group: g})));
    const engaged = friends.map((f) => f.target && hostileIds.get(f.target)).filter(Boolean);
    for (const e of engaged) { rangersTargets.add(e.hull); hostileHulls[e.id] = e.hull; }
    if (engaged.length && !rangersOn) { rangersOn = engaged[0]; await mark('rangers engage ' + engaged[0].hull + ' ' + engaged[0].id); }
    if (sawNode && notes.samples.length < 400 && Math.round(t) % 2 === 0)
      notes.samples.push({t, node: rep.node, pilot: rep.pilot && {x: rep.pilot.x, z: rep.pilot.z, speed: rep.pilot.speed, hull: rep.pilot.hull, shield: rep.pilot.shield}, bot: botState, lock: rep.lock, marks: rep.marks?.length ?? 0,
        hostiles: hostiles.map((h) => ({id: h.id, hull: h.hull, d: Math.round(dist(rep.pilot, h)), hp: h.hp, mark: h.mark})),
        friends: friends.map((f) => ({hull: f.hull, g: f.group, tgt: f.target && (hostileIds.get(f.target)?.hull ?? f.target), hp: f.hp}))});
    if (sawNode && rep.node !== nodeId || rep.stage !== 'active') { endedAt = t; break; }
    if (nodeT0 !== null && t - nodeT0 > maxSeconds) break;
  }
  await mark('end: node ' + latest.node + ' stage ' + latest.stage + (endedAt ? '' : ' (time cap)'));
  running = false; await loop.catch(() => {});
  notes.summary = {endedAt, sawNode, hostilesSeen, maxHostileRange, contact, lockSeen, markSeen, rangersOn, rangerTargetHulls: [...rangersTargets], finalNode: latest.node, finalStage: latest.stage,
    hostilesAlive: hostilesOf(latest).length, flownSeconds: +((Date.now() - T0) / 1000).toFixed(0)};
  c('reached the node by the marker', sawNode, 'entry ' + entryNode);
  c('hostiles appeared in the node', hostilesSeen, String(maxHostileRange));
  c('pilot reached contact range', contact);
  c('rangers/fleet engaged a hostile', !!rangersOn, rangersOn ? rangersOn.hull : '');
  c('designation lock built', lockSeen); c('a ship was marked', markSeen);
  c('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { c('script', false, String(error?.stack ?? error)); }
finally {
  running = false;
  try { await film?.stop(); } catch { /* flushed by finish */ }
  staging?.stop();
  writeFileSync(join(outDir, 'notes.json'), JSON.stringify(notes, null, 1));
  console.log('summary', JSON.stringify(notes.summary));
}
await checks.finish(page, 'results.json');
