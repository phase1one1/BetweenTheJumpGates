import { spawn } from 'node:child_process';
import { randomBytes, X509Certificate } from 'node:crypto';
import { once } from 'node:events';
import { access, mkdir, mkdtemp, readdir, readFile, rename, rm } from 'node:fs/promises';
import { get } from 'node:http';
import { connect, createServer, isIPv4 } from 'node:net';
import { createServer as createTlsServer } from 'node:tls';
import { networkInterfaces } from 'node:os';
import { basename, join } from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs, parseEnv } from 'node:util';

const project = new URL('../', import.meta.url);
const cwd = fileURLToPath(project);
const clientDir = join(cwd, 'apps', 'client');
const distDir = join(clientDir, 'dist');
const loopback = '127.0.0.1';
const windows = process.platform === 'win32';
const readyMarker = 'Epsilon backend ready';
const START_SECONDS = 180;

function privateIPv4(ip) {
  if (!isIPv4(ip)) return false;
  const [first, second] = ip.split('.').map(Number);
  return first === 10 || (first === 172 && second >= 16 && second <= 31) || (first === 192 && second === 168);
}

function lanAddress(specified) {
  const adapters = Object.entries(networkInterfaces());
  const addresses = (entries) => [...new Set(entries.flatMap(([, list]) =>
    list.filter(({ internal, address }) => !internal && privateIPv4(address)).map(({ address }) => address)))];
  if (specified !== undefined) {
    if (addresses(adapters).includes(specified)) return specified;
    throw new Error('--host must be a private IPv4 address assigned to this machine.');
  }
  const physical = adapters.filter(([name]) => !/virtual|vethernet|hyper-v|wsl|vmware|vbox|docker|tailscale|zerotier|vpn|wireguard/i.test(name));
  const candidates = addresses(physical);
  if (candidates.length === 1) return candidates[0];
  const configured = addresses(adapters);
  const suffix = configured.length ? ` Available private addresses: ${configured.join(', ')}.` : '';
  throw new Error(`A single LAN address could not be selected.${suffix} Specify one with --lan --host <address>.`);
}

function launchRelay(address, sockets, gamePort, relayTargetPort, tls) {
  function forward(incoming) {
    const outgoing = connect(relayTargetPort, loopback);
    sockets.add(incoming);
    sockets.add(outgoing);
    for (const [socket, peer] of [[incoming, outgoing], [outgoing, incoming]]) {
      socket.on('error', () => peer.destroy());
      socket.once('close', () => {
        sockets.delete(socket);
        if (!socket.readableEnded) peer.destroy();
      });
    }
    incoming.pipe(outgoing).pipe(incoming);
  }
  const relay = tls ? createTlsServer({...tls, handshakeTimeout:5000},forward) : createServer(forward);
  if (tls) relay.on('connection',socket=>{
    sockets.add(socket);
    socket.once('close',()=>sockets.delete(socket));
  });
  relay.maxConnections = 96;
  relay.listen(gamePort, address);
  return relay;
}

function healthy(port, origin) {
  return new Promise((resolve) => {
    const request = get({ host: loopback, port, path: '/game/health', headers: { Host: new URL(origin).host } }, (response) => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => {
        body += chunk;
        if (body.length > 16) request.destroy();
      });
      response.on('end', () => resolve(response.statusCode === 200 && body === 'ready'));
      response.on('error', () => resolve(false));
    });
    request.setTimeout(400, () => request.destroy());
    request.on('error', () => resolve(false));
  });
}

export async function publishClientBuild(staging, destination) {
  const entries = await readdir(staging);
  if (!entries.includes('assets') || !entries.includes('index.html') ||
      entries.some(name=>!['index.html','assets','outfit-art','outfit-catalog.html'].includes(name))) {
    throw new Error('Expected a client build containing index.html and the hashed assets directory.');
  }
  const stagingAssets = join(staging, 'assets');
  const assets = await readdir(stagingAssets, { withFileTypes: true });
  if (!assets.length || assets.some((asset) => !asset.isFile() || !/-[\w-]{8}\.[\w]+$/.test(asset.name))) {
    throw new Error('The staged client build contains unexpected asset names.');
  }

  const destinationAssets = join(destination, 'assets');
  await mkdir(destinationAssets, { recursive: true });
  for (const { name } of assets) {
    const source = join(stagingAssets, name);
    const target = join(destinationAssets, name);
    try {
      const oldAsset = await readFile(target);
      if (!(await readFile(source)).equals(oldAsset)) throw new Error(`Build asset hash collision: ${name}`);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      await rename(source, target);
    }
  }
  if(entries.includes('outfit-art')){
    const art=await readdir(join(staging,'outfit-art'),{withFileTypes:true});
    if(art.some(file=>!file.isFile() || !/^[\w-]+\.webp$/.test(file.name)))
      throw new Error('Unexpected entry in the staged outfit artwork.');
    const target=join(destination,'outfit-art');
    await mkdir(target,{recursive:true});
    for(const file of art)await rename(join(staging,'outfit-art',file.name),join(target,file.name));
  }
  // Once its assets are available, atomically replace the entry point. Earlier assets may still be in use.
  if(entries.includes('outfit-catalog.html'))await rename(join(staging,'outfit-catalog.html'),join(destination,'outfit-catalog.html'));
  await rename(join(staging, 'index.html'), join(destination, 'index.html'));
}

async function checkPort(port, address) {
  const probe = createServer().listen(port, address);
  await once(probe, 'listening');
  await new Promise((resolve) => probe.close(resolve));
}

async function runBackend() {
  const commands = createInterface({ input: process.stdin });
  const [line] = await once(commands, 'line');
  const { startHost } = await import('../apps/server/main.mjs');
  const settings=JSON.parse(line);
  const clientRoot=settings.clientSlot ? join(distDir,'hosts',String(settings.clientSlot)) : distDir;
  const { server } = await startHost(settings,clientRoot);
  const stop = () => server.gracefullyShutdown(true);
  commands.once('close', stop);
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  if (commands.closed) await stop();
  console.log(readyMarker);
}

async function main() {
  const { values } = parseArgs({ options: {
    lan: { type: 'boolean' }, temporary: {type:'boolean'}, host: { type: 'string' }, hostname: {type:'string'}, 'import-sqlite': {type:'boolean'},
    cert: {type:'string'}, key: {type:'string'}, port: { type: 'string' }, build: { type: 'boolean' }, save: {type:'string'}, help: { type: 'boolean', short: 'h' },
  } });
  if (values.help) {
    console.log('Usage: node scripts/play.mjs [--build] [--port <port>] [--save <name> [--import-sqlite] | --temporary] [--lan [--host <private IPv4>] [--cert <PEM> --key <PEM> [--hostname <DNS name>]]]');
    return;
  }
  if (values.temporary && values.save !== undefined) throw new Error('Choose either a named save or a temporary flight.');
  if (values.lan && !values.temporary) values.save ??= 'between-jumpgates';
  values.port ??= values.lan && values.save ? '2570' : '2567';
  if (values.host !== undefined && !values.lan) throw new Error('--host requires --lan.');
  if (values['import-sqlite'] && !values.save) throw new Error('--import-sqlite requires a named save.');
  let pilotDatabase;
  if (values.save) {
    const defaults = await readFile(new URL('.env', project), 'utf8').then(parseEnv).catch(error => {
      if (error.code === 'ENOENT') return {};
      throw error;
    });
    pilotDatabase = process.env.B5_PILOT_DATABASE_URL || process.env.DATABASE_URL || defaults.B5_PILOT_DATABASE_URL || defaults.DATABASE_URL;
    if (!pilotDatabase) throw new Error('Set DATABASE_URL for named PostgreSQL saves in .env or the host environment.');
  }
  if (values.save !== undefined && !/^[a-z0-9][a-z0-9_-]{0,39}$/.test(values.save)) {
    throw new Error('Use 1 to 40 lowercase letters, digits, underscores or hyphens for a save name.');
  }
  if ((values.cert !== undefined || values.key !== undefined) && !(values.lan && values.cert && values.key)) {
    throw new Error('Supply --lan, --cert and --key together for HTTPS.');
  }
  if (values.hostname !== undefined && (!values.cert || !/^(?=.{1,253}$)[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i.test(values.hostname))) {
    throw new Error('--hostname requires HTTPS and a valid DNS name resolving to the LAN adapter.');
  }
  if (!['win32', 'linux', 'darwin'].includes(process.platform)) throw new Error('This launcher supports Windows with Ubuntu-24.04 WSL, Linux and macOS.');

  const address = values.lan ? lanAddress(values.host) : loopback;
  const gamePort = Number(values.port);
  if (!/^\d+$/.test(values.port) || gamePort < 1024 || gamePort > 65526) throw new Error('--port must be between 1024 and 65526.');
  const relayTargetPort = gamePort + 9;
  const slotDir=join(distDir,'hosts',String(gamePort));
  const isolatedBuild=gamePort!==2567 && (values.build || await access(join(slotDir,'index.html')).then(()=>true,()=>false));
  const clientRoot=isolatedBuild ? slotDir : distDir;
  let tls;
  if (values.cert) {
    const [cert,key]=await Promise.all([readFile(values.cert),readFile(values.key)]);
    const leaf=new X509Certificate(cert);
    const matches=values.hostname ? leaf.checkHost(values.hostname) : leaf.checkIP(address);
    if (!matches) throw new Error('The certificate must cover the published LAN hostname or IP address.');
    tls={cert,key};
  }
  const origin = new URL(`${tls ? 'https' : 'http'}://${values.hostname || address}:${gamePort}`).origin;
  const pin = (await readFile(new URL('.nvmrc', project), 'utf8')).trim();
  // Only Linux and WSL have a Node inside .toolchain to fall back on.
  if (process.platform === 'darwin' && process.versions.node !== pin) throw new Error(`Use Node ${pin}; this is ${process.versions.node}.`);
  const pinnedNode = `./.toolchain/node-v${pin}-linux-x64/bin/node`;
  const runtime = windows || process.versions.node !== pin ? pinnedNode : process.execPath;
  const spawnNode = (args, stdio) => windows
    ? spawn('wsl.exe', ['--distribution', 'Ubuntu-24.04', '--cd', cwd, '--exec', runtime, ...args], { cwd, stdio, windowsHide: true })
    : spawn(runtime, args, { cwd, stdio });

  const sockets = new Set();
  let relay;
  let child;
  let childDone;
  let stopping = false;
  const stop = () => {
    stopping = true;
    relay?.close();
    for (const socket of sockets) socket.destroy();
    if (child?.stdin) child.stdin.end();
    else child?.kill();
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);

  try {
    // WSL forwards the backend to Windows loopback. A LAN relay binds only the selected Windows adapter.
    const behindRelay = values.lan && (windows || !!tls);
    const backendPort = behindRelay ? relayTargetPort : gamePort;
    if (behindRelay || windows || values.build) await checkPort(backendPort, behindRelay || windows ? loopback : address);
    if (behindRelay) {
      relay = launchRelay(address, sockets, gamePort, relayTargetPort,tls);
      await once(relay, 'listening');
    }
    if (stopping) return;

    if (values.build) {
      const staging = await mkdtemp(join(clientDir, '.play-build-'));
      try {
        if (stopping) return;
        child = spawnNode(['node_modules/vite/bin/vite.js', 'build', 'apps/client', '--outDir', basename(staging)], 'inherit');
        const [code] = await once(child, 'exit');
        if (stopping) return;
        if (code !== 0) throw new Error(`Client build exited with code ${code}. Check the pinned Linux Node and workspace dependencies.`);
        await publishClientBuild(staging, clientRoot);
      } finally {
        await rm(staging, { recursive: true, force: true });
      }
    }
    await access(join(clientRoot, 'index.html')).catch(() => {
      throw new Error('The client build is missing. Run node scripts/play.mjs --build first.');
    });
    if (stopping) return;

    const hostKey = randomBytes(24).toString("base64url");
    const invite = values.lan ? randomBytes(18).toString('base64url') : undefined;
    child = spawnNode(['scripts/play.mjs', '--backend'], ['pipe', 'pipe', 'inherit']);
    childDone = new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('close', resolve);
    });
    child.stdin.on('error', () => {});
    const output = createInterface({ input: child.stdout });
    const ready = new Promise((resolve) => output.on('line', (line) => {
      if (line === readyMarker) resolve(true);
      else console.log(line);
    }));
    if (stopping) return;
    child.stdin.write(`${JSON.stringify({ clientSlot:isolatedBuild ? gamePort : undefined,B5_BIND_HOST: behindRelay ? loopback : address, B5_PORT: String(backendPort),
      B5_PUBLIC_ORIGIN: values.lan ? origin : undefined, B5_INVITE: invite, B5_HOST_KEY:hostKey, B5_DEV_SAVE: values.save, B5_TEST_FORCE_AMBUSH: values.temporary ? process.env.B5_TEST_FORCE_AMBUSH : undefined,
      B5_PILOT_DATABASE_URL: pilotDatabase, B5_WORLDS:pilotDatabase ? '1' : undefined, B5_IMPORT_SQLITE: values['import-sqlite'] ? '1' : undefined })}\n`);
    // Loading the server from the Windows disk alone takes about 14 s, and a save with several worlds comes on top. A crash ends the wait at once.
    const slow = setTimeout(() => console.log('Still starting: loading the server and the saved worlds…'), 20_000);
    const initialized = await Promise.race([ready, childDone.then(() => false), delay(START_SECONDS * 1000, 'slow', { ref: false })]);
    clearTimeout(slow);
    if (stopping) return;
    if (initialized === 'slow') throw new Error(`The host did not start within ${START_SECONDS} seconds. The PC may be busy: try again.`);
    if (!initialized) throw new Error(windows ? 'The WSL host failed to start. Check Ubuntu-24.04 and the pinned Linux Node runtime.' : 'The flight host failed to start.');

    if (windows) {
      let forwarded = false;
      for (let attempt = 0; attempt < 20 && !stopping; attempt++) {
        if (await healthy(backendPort, origin)) { forwarded = true; break; }
        await delay(350);
      }
      if (stopping) return;
      if (!forwarded) throw new Error(`WSL started but Windows cannot reach its forwarded loopback port ${backendPort}. Check WSL localhost forwarding.`);
    }

    console.log(`Open ${origin}${invite ? '/#invite=' + encodeURIComponent(invite) : ''}`);
    console.log(`Private host controls: ${origin}/#${new URLSearchParams({...(invite ? {invite} : {}),hostKey})}`);
    if (invite) console.log(`LAN invite: ${invite}`);
    console.log(values.save ? `Sortie save: ${values.save}` : 'Temporary flight. Progress ends when the host closes.');
    const code = await childDone;
    if (!stopping) throw new Error(`The flight host exited with code ${code}.`);
  } finally {
    stop();
    if (childDone) {
      const exited = await Promise.race([childDone.then(() => true, () => true), delay(5000, false, { ref: false })]);
      if (!exited) child?.kill();
    }
    process.removeListener('SIGINT', stop);
    process.removeListener('SIGTERM', stop);
  }
}

if (import.meta.main) {
  try {
    await (process.argv[2] === '--backend' ? runBackend() : main());
  } catch (error) {
    console.error(error.code === 'EADDRINUSE' ? `Port already in use at ${error.address}:${error.port}.` : error.message);
    process.exitCode = 1;
  }
}
