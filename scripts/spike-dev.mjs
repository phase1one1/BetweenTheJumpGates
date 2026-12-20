// Local compatibility fixture only: no game state, authentication or LAN deployment.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Dependency injection keeps lifecycle tests independent of network ports and processes.
export function createRunner({ spawnChild, specs, stdout, stderr, setTimer = setTimeout, clearTimer = clearTimeout }) {
  const children = [];
  const ready = new Set();
  let nextIndex = 0;
  let stopping = false;
  let exitCode = 0;
  let startupTimer;
  let killTimer;
  let resolveDone;
  const done = new Promise((resolve) => { resolveDone = resolve; });

  function finishIfStopped() {
    if (!stopping || children.some(({ child }) => child.pid && child.exitCode === null && child.signalCode === null)) return;
    clearTimer(killTimer);
    resolveDone(exitCode);
  }

  function stop(code) {
    if (stopping) return;
    stopping = true;
    exitCode = code;
    clearTimer(startupTimer);
    stdout.write('Stopping compatibility services.\n');
    for (const { child } of children) {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
    }
    killTimer = setTimer(() => {
      for (const { child } of children) {
        if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
      }
    }, 5000);
    killTimer?.unref?.();
    finishIfStopped();
  }

  function start({ name, args, readyPattern }) {
    const child = spawnChild(args);
    children.push({ name, child });
    let recent = '';
    for (const [stream, output] of [[child.stdout, stdout], [child.stderr, stderr]]) {
      stream.on('data', (chunk) => {
        output.write(chunk);
        recent = (recent + chunk.toString()).slice(-2000);
        if (/EADDRINUSE/.test(recent)) {
          stderr.write(`${name} could not bind its configured port.\n`);
          stop(1);
        } else if (!stopping && !ready.has(name) && readyPattern.test(recent)) {
          ready.add(name);
          if (ready.size === specs.length) clearTimer(startupTimer);
          else startNext();
        }
      });
    }
    child.on('error', (error) => {
      stderr.write(`${name} could not start: ${error.message}\n`);
      stop(1);
    });
    child.on('exit', (code, signal) => {
      if (!stopping) {
        stderr.write(`${name} exited unexpectedly (${signal || code}); stopping the other service.\n`);
        stop(typeof code === 'number' && code !== 0 ? code : 1);
      }
      finishIfStopped();
    });
  }

  function startNext() {
    if (!stopping && nextIndex < specs.length) start(specs[nextIndex++]);
  }

  startupTimer = setTimer(() => {
    stderr.write('Compatibility services did not both report readiness within 20 seconds.\n');
    stop(1);
  }, 20000);
  startNext();
  return { stop, done };
}

function main() {
  const require = createRequire(import.meta.url);
  let vite;
  try { vite = join(dirname(require.resolve('vite/package.json')), 'bin/vite.js'); }
  catch {
    console.error('Vite is not installed in this workspace. Install the pinned dependencies first.');
    process.exitCode = 1;
    return;
  }
  // Strip opt-in LAN binding even if inherited from a user shell. This runner is local only.
  const childEnv = { ...process.env, B5_LAN_HOST: '' };
  const runner = createRunner({
    spawnChild: (args) => spawn(process.execPath, args, { cwd: root, env: childEnv, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }),
    specs: [
      { name: 'Compatibility server', args: [join(root, 'tools/compatibility/server.mjs')], readyPattern: /Compatibility room listening on/ },
      { name: 'Vite', args: [vite, '--config', join(root, 'tools/compatibility/vite.config.mjs')], readyPattern: /ready in/ },
    ],
    stdout: process.stdout,
    stderr: process.stderr,
  });
  process.on('SIGINT', () => runner.stop(0));
  process.on('SIGTERM', () => runner.stop(0));
  console.log('Starting local compatibility services; wait for both readiness messages.');
  console.log('Client: http://127.0.0.1:5173/ — press Ctrl+C to stop.');
  runner.done.then((code) => { process.exitCode = code; });
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) main();
