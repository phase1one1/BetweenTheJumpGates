// Pilot bots that fly through the real controls. Part of the browser test harness (edge.mjs, host.mjs, bot.mjs).
//
// Browser-side bot (Windows Node, drives the page's own socket; see tools/validation/hyperspace-live-lib.mjs for the original):
//   const page = await launchEdge({hooks: [BOT_HOOK]});        // BOT_HOOK must be registered before the page loads
//   ... joinAsPilot(page, url) ...
//   await flyTo(page, (state) => site, 150000);                 // same guidance maths as the G assist; true when in range
//   await botInput(page, {thrust: 1, fire: true});              // one input frame; while botOn the page's own input is dropped
//   await botOn(page, false);                                   // hand the controls back to the keyboard
//
// Server-side bot (Linux Node, inside a serveStaging script; flies the joined pilot through setInput, never writes health):
//   const bot = startServerBot(h, (pilot, world, dt) => combatBot.step(pilot, {hostiles, goal, hold: 450, dt}));
//   bot.stop();   // return null from decide() to idle
// The page's own client sends input with a lower sequence number, so the server bot wins (seq starts at 1e7).
import {interactionRadius, setInput, withinSiteRange} from '../../../packages/sim/flight.mjs';
import {sleep} from './edge.mjs';

/** Drops the page's own 'input' messages while window.__botOn is true, except those sent through botInput(). */
export const BOT_HOOK = `(()=>{const send=WebSocket.prototype.send;const pat=[0x69,0x6e,0x70,0x75,0x74];
  WebSocket.prototype.send=function(d){if(window.__botOn&&!window.__mine&&d&&d.byteLength&&d.byteLength<400){const b=ArrayBuffer.isView(d)?new Uint8Array(d.buffer,d.byteOffset,d.byteLength):new Uint8Array(d);outer:for(let i=0;i<Math.min(b.length-4,12);i++){for(let j=0;j<5;j++)if(b[i+j]!==pat[j])continue outer;return;}}return send.call(this,d);};})()`;

export const botOn = (page, on = true) => page.js('window.__botOn=' + on);
export const botInput = (page, input) => page.js('(()=>{window.__mine=true;try{globalThis.b5Send("input",' + JSON.stringify({
  seq: Math.floor(Date.now() % 1e9), flightAssist: true, drift: false, thrust: 0, strafe: 0, lift: 0, turn: 0, look: 0, roll: 0,
  brake: false, fire: false, kinetic: false, pdTarget: '', interact: false, choice: '', power: '', ...input}) + ');}finally{window.__mine=false;}})()');
export const gameState = (page) => page.js('JSON.stringify(globalThis.b5LastState??null)').then((v) => (v ? JSON.parse(v) : null));
/** Send a client message (portOrder, etc.) without the bot filter. */
export const sendMessage = (page, type, message) => page.js(`(()=>{window.__mine=true;try{globalThis.b5Send(${JSON.stringify(type)},${JSON.stringify(message ?? null)});}finally{window.__mine=false;}})()`);

/** Fly to pickSite(state) -> {x,y,z,...} and brake in range. Resolves true on arrival, false on timeout. */
export async function flyTo(page, pickSite, ms = 150000) {
  await botOn(page, true);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const t0 = Date.now(); let seq = Math.floor(Date.now() % 1e9);
  while (Date.now() - t0 < ms) {
    const st = await gameState(page); const me = st?.pilots.find((x) => x.account); const site = st && pickSite(st);
    if (!me || !site || me.docked || me.jump) { await sleep(300); continue; }
    if (withinSiteRange(me, site) && me.speed < 20) { await botInput(page, {brake: true, seq: ++seq}); return true; }
    const x = site.x - me.x, y = site.y - me.y, z = site.z - me.z;
    const v = Math.atan2(x, z) - me.yaw, yaw = Math.atan2(Math.sin(v), Math.cos(v)), pitch = Math.atan2(y, Math.hypot(x, z)) - me.pitch;
    const cs = Math.cos(me.roll || 0), sn = Math.sin(me.roll || 0);
    const range = Math.hypot(x, y, z), remaining = Math.max(0, range - Math.max(0, interactionRadius(site) - 12));
    const safe = Math.sqrt(2 * Math.max(1, me.ratedAcceleration) * remaining) * .78;
    let thrust = 1, brake = false;
    if (withinSiteRange(me, site) || me.speed > safe) { thrust = 0; brake = true; }
    else if (Math.hypot(yaw, pitch) > .15) { thrust = 0; brake = me.speed > 12; }
    await botInput(page, {seq: ++seq, turn: clamp(yaw * 2.6 * cs - pitch * 3 * sn, -1, 1), look: clamp(pitch * 3 * cs + yaw * 2.6 * sn, -1, 1), thrust, brake});
    await sleep(90);
  }
  return false;
}

/**
 * Server side: every 33 ms ask decide(pilot, world, dt) for an input and send it as the joined pilot (pilot id from h.pilotOf()).
 * `h` is the object returned by serveStaging. Skips docked or jumping pilots.
 */
export function startServerBot(h, decide, {hz = 30} = {}) {
  let seq = 1e7, last = Date.now();
  const timer = setInterval(() => {
    const now = Date.now(), dt = Math.min(.1, Math.max(.01, (now - last) / 1000)); last = now;
    if (!h.region) return;
    const pilot = h.pilotOf(), world = pilot && h.worldOf(pilot);
    if (!pilot || !world || pilot.docked || pilot.jump) return;
    pilot.seq = seq = Math.max(pilot.seq ?? 0, seq);// a second bot goes on from the first one's count, or its input is ignored
    const cmd = decide(pilot, world, dt);
    if (cmd) setInput(world, pilot.id, {seq: ++seq, ...cmd});
  }, Math.round(1000 / hz));
  return {stop: () => clearInterval(timer)};
}
