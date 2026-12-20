import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { createRunner } from './spike-dev.mjs';

class FakeChild extends EventEmitter {
  constructor(pid) {
    super();
    this.pid = pid;
    this.exitCode = null;
    this.signalCode = null;
    this.stdout = new EventEmitter();
    this.stderr = new EventEmitter();
    this.signals = [];
    this.ignoreTerm = false;
  }
  kill(signal) {
    this.signals.push(signal);
    if (signal === 'SIGTERM' && this.ignoreTerm) return true;
    queueMicrotask(() => this.exit(null, signal));
    return true;
  }
  exit(code, signal = null) {
    this.exitCode = code;
    this.signalCode = signal;
    this.emit('exit', code, signal);
  }
}

function harness() {
  const children = [];
  const timers = [];
  const output = { stdout: '', stderr: '' };
  const runner = createRunner({
    spawnChild: () => { const child = new FakeChild(children.length + 1); children.push(child); return child; },
    specs: [
      { name: 'server', args: ['server'], readyPattern: /server ready/ },
      { name: 'client', args: ['client'], readyPattern: /client ready/ },
    ],
    stdout: { write: (chunk) => { output.stdout += chunk; } },
    stderr: { write: (chunk) => { output.stderr += chunk; } },
    setTimer: (fn, ms) => { const timer = { fn, ms, cleared: false }; timers.push(timer); return timer; },
    clearTimer: (timer) => { if (timer) timer.cleared = true; },
  });
  return { runner, children, timers, output };
}

test('readiness cancels startup timeout and normal stop terminates both children', async () => {
  const { runner, children, timers } = harness();
  assert.equal(children.length, 1, 'client must not start before server readiness');
  children[0].stdout.emit('data', Buffer.from('server '));
  assert.equal(children.length, 1, 'partial readiness must not start the client');
  children[0].stdout.emit('data', Buffer.from('ready'));
  assert.equal(children.length, 2, 'client starts once the server reports readiness');
  children[1].stdout.emit('data', Buffer.from('client ready'));
  assert.equal(timers[0].cleared, true);
  runner.stop(0);
  assert.equal(await runner.done, 0);
  assert.deepEqual(children.map((child) => child.signals), [['SIGTERM'], ['SIGTERM']]);
});

test('unexpected child exit propagates its failure and stops the other child', async () => {
  const { runner, children } = harness();
  children[0].stdout.emit('data', Buffer.from('server ready'));
  children[0].exit(7);
  assert.equal(await runner.done, 7);
  assert.deepEqual(children[1].signals, ['SIGTERM']);
});

test('server address conflict stops without launching client even if process did not exit', async () => {
  const { runner, children, output } = harness();
  children[0].stderr.emit('data', Buffer.from('Error: EADDR'));
  children[0].stderr.emit('data', Buffer.from('INUSE'));
  assert.equal(await runner.done, 1);
  assert.match(output.stderr, /could not bind/);
  assert.equal(children.length, 1, 'server failure must not launch the client');
  assert.deepEqual(children[0].signals, ['SIGTERM']);
});

test('shutdown before server readiness never launches the client', async () => {
  const { runner, children } = harness();
  runner.stop(0);
  children[0].stdout.emit('data', Buffer.from('server ready'));
  assert.equal(await runner.done, 0);
  assert.equal(children.length, 1);
});

test('startup timeout fails and escalates a stuck child to SIGKILL', async () => {
  const { runner, children, timers } = harness();
  children[0].stdout.emit('data', Buffer.from('server ready'));
  children[0].ignoreTerm = true;
  timers[0].fn();
  assert.deepEqual(children[0].signals, ['SIGTERM']);
  const forceTimer = timers.find((timer) => timer.ms === 5000);
  forceTimer.fn();
  assert.equal(await runner.done, 1);
  assert.deepEqual(children[0].signals, ['SIGTERM', 'SIGKILL']);
});

test('spawn error stops the other service and reports failure', async () => {
  const { runner, children, output } = harness();
  children[0].stdout.emit('data', Buffer.from('server ready'));
  children[1].pid = undefined;
  children[1].emit('error', new Error('spawn failed'));
  assert.equal(await runner.done, 1);
  assert.match(output.stderr, /spawn failed/);
  assert.deepEqual(children[0].signals, ['SIGTERM']);
});
