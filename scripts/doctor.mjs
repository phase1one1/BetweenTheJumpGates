import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { connect } from 'node:net';
import { platform, release } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describePackageManagerPin } from './doctor-package.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const windows = platform() === 'win32';
const read = (path) => readFileSync(resolve(root, path), 'utf8').trim();
const decode = (bytes) => {
  if (!bytes?.length) return '';
  // wsl.exe writes UTF-16LE when stdout is redirected on some Windows versions.
  return bytes.toString(bytes.length > 2 && bytes[1] === 0 ? 'utf16le' : 'utf8').trim();
};
function run(label, command, args, { shim = false } = {}) {
  // Only fixed commands and fixed arguments are sent to cmd.exe for Windows .cmd shims.
  const executable = windows && shim ? process.env.ComSpec || 'cmd.exe' : command;
  const argv = windows && shim ? ['/d', '/s', '/c', `${command}.cmd ${args.join(' ')}`] : args;
  const result = spawnSync(executable, argv, { cwd: root, timeout: 10000, windowsHide: true });
  const output = [decode(result.stdout), decode(result.stderr), result.error?.message].filter(Boolean).join('\n');
  console.log(`\n${label}: ${result.status === 0 ? 'OK' : 'unavailable or failed'}`);
  console.log(output || 'No output');
  return result.status === 0;
}
function portProbe(port) {
  return new Promise((done) => {
    const socket = connect({ host: '127.0.0.1', port });
    socket.setTimeout(1500);
    socket.once('connect', () => { socket.destroy(); done('accepting TCP connections'); });
    socket.once('error', () => { socket.destroy(); done('not accepting TCP connections'); });
    socket.once('timeout', () => { socket.destroy(); done('connection timed out'); });
  });
}

console.log(`Platform: ${platform()} ${release()}; Node: ${process.version}`);
console.log(`Project: ${root}`);
console.log(`Shell: ${process.env.SHELL || process.env.ComSpec || 'unknown'}; WSL distribution: ${process.env.WSL_DISTRO_NAME || 'not detected'}`);
if (existsSync(resolve(root, '.nvmrc'))) {
  try {
    const pinned = read('.nvmrc').replace(/^v/, '');
    if (!/^(?:0|[1-9]\d{0,8})\.(?:0|[1-9]\d{0,8})\.(?:0|[1-9]\d{0,8})$/.test(pinned)) console.log('Node pin: unavailable (invalid .nvmrc)');
    else console.log(`Node pin: ${pinned}; current ${process.version.slice(1) === pinned ? 'matches' : 'DOES NOT match'}`);
  } catch { console.log('Node pin: unavailable (.nvmrc could not be read)'); }
}
if (existsSync(resolve(root, 'package.json'))) {
  try { console.log(`Package manager pin: ${describePackageManagerPin(read('package.json'))}`); }
  catch { console.log('Package manager pin: unavailable (package.json could not be read)'); }
} else console.log('Package manager pin: unavailable (package.json missing)');
console.log(`Local .env: ${existsSync(resolve(root, '.env')) ? 'present' : 'absent (see .env.example)'}`);
console.log('Environment presence (values hidden):');
for (const key of ['DATABASE_URL', 'B5_DB_PORT', 'B5_CLIENT_PORT', 'B5_SERVER_PORT', 'B5_PUBLIC_ORIGIN', 'B5_DEV_AUTH']) {
  console.log(`  ${key}: ${process.env[key] ? 'set in process' : 'not set in process'}`);
}
run('Git', 'git', ['--version']);
run('npm', 'npm', ['--version'], { shim: true });
const pnpmAvailable = run('pnpm', 'pnpm', ['--version'], { shim: true });
if (!pnpmAvailable) {
  console.log('Check Corepack availability before attempting network installation.');
  run('Corepack', 'corepack', ['--version'], { shim: true });
}
if (windows) run('WSL distributions', 'wsl', ['--list', '--verbose']);
run('Docker client and server', 'docker', ['version']);
run('Docker Compose', 'docker', ['compose', 'version']);
run('Project database container', 'docker', ['compose', 'ps', 'db']);
run('Blender', 'blender', ['--version']);
run('glTF Transform', 'gltf-transform', ['--version'], { shim: true });
run('KTX encoder', 'toktx', ['--version']);
for (const [name, port] of [['database default', 54329], ['client default', 5173], ['server default', 2567]]) {
  console.log(`${name} 127.0.0.1:${port}: ${await portProbe(port)}`);
}
console.log('\nTCP connectivity alone does not establish service identity or readiness. Ports shown are defaults; inspect local configuration for overrides.');
console.log('Diagnostic does not install software, start services, validate credentials, or establish compatibility. Sandbox restrictions can hide host tools and services.');
