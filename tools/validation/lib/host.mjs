// Disposable game hosts for browser checks. Part of the browser test harness (edge.mjs, host.mjs, bot.mjs).
// Windows side (import in your -edge script, runs under Windows Node):
//   const host = await startPlayHost({port: 5410});            // node scripts/play.mjs --lan --port 5410 --temporary --build, parses the URLs
//   host.url (with invite, never commit), host.hostUrl (test-mode controls), host.secrets, host.stop()
//   const root = await buildClient('.tmp/my-check/client');    // client build for a staging host, into .tmp only
//   const staging = await startStagingHost({script: 'tools/validation/my-host.mjs', port: 5411, staticRoot: root, controlDir});
//   staging.url, await staging.command('raiders', {n: 3}) -> {outcome, state}, staging.stop()
//   await joinAsPilot(page, host.url, 'Callsign');             // launch screen -> flying, canvas focused
// Linux side (your tools/validation/my-host.mjs, runs under the pinned Linux Node in WSL; only this part needs @colyseus/core):
//   const h = await serveStaging({commands: {raiders(cmd, h){ const p = h.pilotOf(); h.place(p, 'riftwatch', [0,0,3000]); ...; return 'ok'; }}, view: h => ({...})});
//   Args: <port> <staticRoot> <address> <controlDir>. Real sim paths only; a command may set a pilot's starting state, never fake the result.
// The staging host uses a fixed test invite (TEST_INVITE). Hosts bind to the WSL address; stop() frees the port, including WSL leftovers.
// Give every agent its own port range (the coordinator assigns it). Always call stop() (use try/finally).
import {spawn, spawnSync, execFileSync} from 'node:child_process';
import {closeSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {sleep, redact} from './edge.mjs';

export const TEST_INVITE = 'harness-test-invite-0001'; // 16-128 chars required; a fixed, throwaway invite for staging hosts; not a secret, but keep it out of results anyway
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const distro = 'Ubuntu-24.04';
const windows = process.platform === 'win32';
const pin = () => readFileSync(join(root, '.nvmrc'), 'utf8').trim();
export const linuxNode = () => `./.toolchain/node-v${pin()}-linux-x64/bin/node`;

/** C:\a\b -> /mnt/c/a/b */
export const wslPath = (p) => resolve(p).replace(/^([A-Za-z]):/, (_, d) => '/mnt/' + d.toLowerCase()).replace(/\\/g, '/');
// Output goes to a temp log file, not a pipe: a Windows pipe as stdout made play.mjs crash (0xC0000005) after the client build.
let logCount = 0;
function spawnLogged(cmd, args, opts = {}) {
  const file = join(tmpdir(), `b5-host-${process.pid}-${++logCount}.log`), fd = openSync(file, 'w');
  const child = spawn(cmd, args, {cwd: root, stdio: ['ignore', fd, fd], ...opts});
  closeSync(fd);
  return {child, file, lines: () => (existsSync(file) ? readFileSync(file, 'utf8').split(/\r?\n/) : []), remove: () => rmSync(file, {force: true})};
}
const wslExec = (args) => windows
  ? spawnLogged('wsl.exe', ['--distribution', distro, '--cd', root, '--exec', ...args])
  : spawnLogged(args[0], args.slice(1));
const killTree = (child) => { if (child?.pid) { if (windows) spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], {stdio: 'ignore'}); else child.kill(); } };
/** Free a TCP port inside WSL (kills only the process listening on it). */
export function freeWslPort(port) {
  const args = ['fuser', '-k', `${Number(port)}/tcp`];
  try { windows ? execFileSync('wsl.exe', ['--distribution', distro, '--exec', ...args], {stdio: 'ignore'}) : execFileSync(args[0], args.slice(1), {stdio: 'ignore'}); } catch { /* nothing was listening */ }
}

/** The WSL address that Windows can reach (staging hosts bind to it). */
export function wslAddress() {
  const text = execFileSync('wsl.exe', ['--distribution', distro, '--exec', 'ip', '-4', '-o', 'addr', 'show', 'eth0'], {encoding: 'utf8'});
  const m = /inet (\d+\.\d+\.\d+\.\d+)/.exec(text);
  if (!m) throw new Error('Could not read the WSL eth0 address.');
  return m[1];
}

/**
 * Start `node scripts/play.mjs --lan --port <port> --temporary [--build]` (the real launcher, WSL backend, LAN relay).
 * Returns {url, hostUrl, origin, secrets, log, stop}. url/hostUrl contain the invite and host key: redact() before writing them anywhere.
 */
export async function startPlayHost({port, build = true, timeoutMs = 180000} = {}) {
  if (!port) throw new Error('startPlayHost needs a port from your assigned range.');
  const run = spawnLogged(process.execPath, ['scripts/play.mjs', '--lan', '--port', String(port), '--temporary', ...(build ? ['--build'] : [])]);
  let exited = false; run.child.once('exit', () => { exited = true; });
  const find = (prefix) => run.lines().find((l) => l.startsWith(prefix))?.slice(prefix.length).trim();
  const stop = () => { killTree(run.child); freeWslPort(port + 9); freeWslPort(port); run.remove(); };
  for (let t = Date.now(); !find('Private host controls: ') && Date.now() - t < timeoutMs && !exited; ) await sleep(300);
  const url = find('Open '), hostUrl = find('Private host controls: ');
  if (!url || !hostUrl) { const tail = run.lines().filter(Boolean).slice(-4).map((l) => redact(l)); stop(); throw new Error('play.mjs did not report an address. Last output: ' + tail.join(' | ')); }
  const hostKey = new URLSearchParams(hostUrl.split('#')[1] ?? '').get('hostKey');
  return {url, hostUrl, origin: new URL(url).origin, secrets: [find('LAN invite: '), hostKey].filter(Boolean), stop};
}

/** Build the client into outDir (use a folder under .tmp) with the pinned Linux Node, and return its absolute path. */
export async function buildClient(outDir) {
  const out = resolve(outDir); mkdirSync(out, {recursive: true});
  const run = wslExec([linuxNode(), 'node_modules/vite/bin/vite.js', 'build', 'apps/client', '--outDir', wslPath(out), '--emptyOutDir']);
  const [code] = await new Promise((r) => run.child.once('exit', (...a) => r(a)));
  const tail = run.lines().filter(Boolean).slice(-6).join(' | '); run.remove();
  if (code !== 0) throw new Error('Client build failed with code ' + code + ': ' + tail);
  return out;
}

/**
 * Start a staging host script (one that calls serveStaging) under Linux Node in WSL.
 * Returns {url, command(name, extra), stop()}; url includes TEST_INVITE.
 */
export async function startStagingHost({script, port, staticRoot, controlDir, address = wslAddress(), timeoutMs = 60000}) {
  if (!port) throw new Error('startStagingHost needs a port from your assigned range.');
  mkdirSync(controlDir, {recursive: true});
  const cmdFile = join(controlDir, 'cmd.json'), resultFile = join(controlDir, 'result.json');
  rmSync(cmdFile, {force: true}); rmSync(resultFile, {force: true});
  const run = wslExec([linuxNode(), script.replace(/\\/g, '/'), String(port), wslPath(staticRoot), address, wslPath(controlDir)]);
  const stop = () => { killTree(run.child); freeWslPort(port); run.remove(); };
  const ready = () => run.lines().some((l) => l.startsWith('host ready'));
  for (let t = Date.now(); !ready() && Date.now() - t < timeoutMs; ) await sleep(250);
  if (!ready()) { const tail = run.lines().filter(Boolean).slice(-5).map((l) => redact(l)); stop(); throw new Error('Staging host did not become ready. Output: ' + tail.join(' | ')); }
  const command = async (name, extra = {}, waitMs = 20000) => {
    rmSync(resultFile, {force: true});
    writeFileSync(cmdFile, JSON.stringify({cmd: name, ...extra}));
    for (let t = Date.now(); Date.now() - t < waitMs; await sleep(250)) {
      if (existsSync(resultFile)) { try { return JSON.parse(readFileSync(resultFile, 'utf8')); } catch { /* still being written */ } }
    }
    throw new Error('Staging host did not answer ' + name);
  };
  return {url: `http://${address}:${port}/#invite=${TEST_INVITE}`, secrets: [TEST_INVITE], command, stop, log: () => run.lines().filter(Boolean).map((l) => redact(l))};
}

/** Browser side: launch screen -> flying. Returns true when the HUD is up. Also clicks the canvas so flight keys work. */
export async function joinAsPilot(page, url, callsign = 'Harness pilot', {settleMs = 2500, focus = true} = {}) {
  await page.goto(url);
  if (!await page.waitForSelector('#callsign', 60000)) return false;
  await page.type('#callsign', callsign);
  await page.waitFor(`!document.querySelector('#launchButton').disabled`);
  await page.click('#launchButton');
  const flying = await page.waitForSelector('#assignment', 60000);
  await sleep(settleMs);
  if (focus) await page.mouseClick(Math.round(page.width / 2), Math.round(page.height * .65));
  return flying;
}

/** Owner "Test mode" checkbox on the launch/flight UI (needs the host-controls URL). Returns 'ok' or 'unavailable'. */
export const setTestMode = (page, on) => page.js(`(()=>{const c=document.querySelector('#testMode');if(!c||c.disabled)return 'unavailable';if(c.checked!==${!!on}){c.checked=${!!on};c.dispatchEvent(new Event('change',{bubbles:true}));}return 'ok';})()`);

/**
 * Linux side. Start the in-process host (apps/server/main.mjs) for a staging script and serve control-file commands.
 * Reads process.argv: <port> <staticRoot> <address> <controlDir>. Resolves to helpers once the host is up.
 * commands: {name(cmd, h) => string}; view(h) => state returned beside every result.
 */
export async function serveStaging({commands = {}, view = () => null, invite = TEST_INVITE} = {}) {
  const [port, staticRoot, address, controlDir] = process.argv.slice(2);
  const {matchMaker} = await import('@colyseus/core');
  const {startHost} = await import('../../../apps/server/main.mjs');
  const {server} = await startHost({B5_PORT: port, B5_BIND_HOST: address, B5_INVITE: invite, B5_PUBLIC_ORIGIN: `http://${address}:${port}`}, staticRoot);
  console.log(`host ready http://${address}:${port}/`);
  const h = {
    region: null,
    async find() { if (h.region) return; const [listing] = await matchMaker.query({name: 'epsilon'}); if (listing) h.region = matchMaker.getLocalRoomById(listing.roomId).region; },
    pilotOf: () => [...h.region.values()].flatMap((w) => [...w.pilots.values()]).find((p) => p.account),
    worldOf: (pilot) => [...h.region.values()].find((w) => w.pilots.get(pilot.id) === pilot),
    /** Move the first joined pilot: place(pilot, systemId, [x,y,z], {portId, yaw, speed}). */
    place(pilot, systemId, [x, y, z], {portId = null, yaw = 0, speed = 0} = {}) {
      for (const w of h.region.values()) w.pilots.delete(pilot.id);
      h.region.get(systemId).pilots.set(pilot.id, pilot);
      Object.assign(pilot, {x, y, z, docked: !!portId, portId, speed, vx: Math.sin(yaw) * speed, vy: 0, vz: Math.cos(yaw) * speed, yaw, pitch: 0, roll: 0});
    },
  };
  const cmdFile = join(controlDir, 'cmd.json'), resultFile = join(controlDir, 'result.json');
  let busy = false;
  setInterval(async () => {
    if (busy) return; busy = true;
    try {
      await h.find();
      if (!h.region || !existsSync(cmdFile)) return;
      const cmd = JSON.parse(readFileSync(cmdFile, 'utf8')); rmSync(cmdFile);
      let outcome;
      try { outcome = {ok: true, result: await commands[cmd.cmd](cmd, h)}; } catch (error) { outcome = {ok: false, error: error.message}; }
      writeFileSync(resultFile, JSON.stringify({cmd: cmd.cmd, outcome, state: view(h)}));
    } finally { busy = false; }
  }, 250);
  process.on('SIGTERM', () => { server.gracefullyShutdown?.().finally(() => process.exit(0)); setTimeout(() => process.exit(0), 1500); });
  return h;
}
