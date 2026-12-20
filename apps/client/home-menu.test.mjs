import test from 'node:test';
import assert from 'node:assert/strict';
import {createHomeMenu, STILL_VIEW, GIVE_UP_MS} from './home-menu.js';

function rig({reduced = false, hidden = false} = {}) {
  const updates = [], errors = [], timers = [], posts = [];
  const doc = {hidden, listeners: new Set(), addEventListener(type, fn) { this.listeners.add(fn); }, removeEventListener(type, fn) { this.listeners.delete(fn); }};
  const canvas = {style: {}};
  const workers = [];
  let clock = 0;
  const menu = createHomeMenu({
    renderer: {update: (view, id) => updates.push({view, id})}, canvas, doc, now: () => clock,
    onError: error => errors.push(error), reducedMotion: () => reduced,
    setTimer: (fn, ms) => { timers.push({fn, ms}); return timers.length; }, clearTimer: id => { if (timers[id - 1]) timers[id - 1].fn = null; },
    makeWorker: () => { const w = {terminated: false, postMessage: message => { posts.push(message); w.sent.push(message); }, terminate() { w.terminated = true; }, sent: []}; workers.push(w); return w; },
  });
  const send = (worker, message) => worker.onmessage?.({data: {request: worker.sent.findLast(m => m.request)?.request, ...message}});
  return {menu, updates, errors, timers, workers, doc, canvas, send, tick: ms => { clock += ms; }, posts};
}
const view = {pilots: [], traffic: [{id: 'a'}], systemId: 'epsilon'};

test('a late message after stop is ignored, and stop on join clears the menu traffic', () => {
  const r = rig(); r.menu.start(null);
  const worker = r.workers[0], session = r.menu.info().session;
  r.send(worker, {type: 'view', session, view});
  assert.equal(r.updates.length, 1);
  r.menu.stop();
  assert.equal(worker.terminated, true);
  assert.deepEqual(r.updates.at(-1), {view: {...STILL_VIEW}, id: null}); // the still, empty snapshot replaces the traffic
  const before = r.updates.length;
  worker.onmessage?.({data: {type: 'view', session, view}}); // handler already cleared; even a direct call must not draw
  r.menu.start(null); // a new session
  r.send(worker, {type: 'view', session, view});
  assert.equal(r.updates.length, before, 'an old session never draws');
  assert.equal(r.menu.info().running, true);
});

test('a hidden tab pauses the worker and a visible one resumes it', () => {
  const r = rig(); r.menu.start(null);
  r.doc.hidden = true; [...r.doc.listeners].forEach(fn => fn());
  r.doc.hidden = false; [...r.doc.listeners].forEach(fn => fn());
  assert.deepEqual(r.workers[0].sent.map(m => m.type), ['start', 'pause', 'resume']);
  r.menu.stop();
  assert.equal(r.doc.listeners.size, 0, 'no listener left behind');
  const hiddenStart = rig({hidden: true}); hiddenStart.menu.start(null);
  assert.deepEqual(hiddenStart.workers[0].sent.map(m => m.type), ['start', 'pause']);
});

test('a worker error gives the still view once, is logged once, and the menu does not start again', () => {
  const r = rig(); r.menu.start(null);
  r.send(r.workers[0], {type: 'error', session: r.menu.info().session, message: 'boom'});
  assert.equal(r.errors.length, 1);
  assert.match(r.errors[0].message, /boom/);
  assert.equal(r.updates.filter(u => u.view.traffic === undefined).length, 1, 'one still view');
  assert.equal(r.workers[0].terminated, true);
  assert.equal(r.canvas.style.opacity, '');
  r.menu.start(null);
  assert.equal(r.workers.length, 1, 'no second worker after a failure');
});

test('a worker that cannot be created gives the still view and one log line', () => {
  const errors = [], updates = [];
  const menu = createHomeMenu({renderer: {update: v => updates.push(v)}, doc: {addEventListener() {}, removeEventListener() {}}, onError: e => errors.push(e), makeWorker: () => { throw new Error('no workers'); }});
  menu.start(null); menu.start(null);
  assert.equal(errors.length, 1);
  assert.equal(updates.length, 1);
});

test('changing pilot sends the new row; the same row sends nothing', () => {
  const r = rig(); r.menu.start({id: 'p1', systemId: 'vesari_gate', portId: 'x'});
  const worker = r.workers[0];
  r.menu.start({id: 'p1', systemId: 'vesari_gate', portId: 'x'});
  r.menu.start({id: 'p2', systemId: 'narn', portId: 'y'});
  r.menu.start({id: 'p2', systemId: 'narn', portId: 'y'}, 'vorchan');
  assert.deepEqual(worker.sent.map(m => m.type), ['start', 'pilot', 'pilot']);
  assert.equal(worker.sent[2].hullId, 'vorchan');
  assert.equal(worker.sent[1].row.id, 'p2');
  assert.equal(worker.sent[0].row.systemId, 'vesari_gate');
});

test('the canvas stays hidden until the first view, then fades in; no fade with reduced motion; the still view shows after the give-up time', () => {
  const r = rig(); r.menu.start(null);
  assert.equal(r.canvas.style.opacity, '0');
  assert.equal(r.timers[0].ms, GIVE_UP_MS);
  r.tick(2500); r.send(r.workers[0], {type: 'view', session: r.menu.info().session, view});
  assert.equal(r.canvas.style.opacity, '');
  assert.match(r.canvas.style.transition, /opacity/);
  assert.equal(r.menu.info().firstViewMs, 2500);
  const reduced = rig({reduced: true}); reduced.menu.start(null);
  assert.equal(reduced.workers[0].sent[0].reduced, true);
  reduced.send(reduced.workers[0], {type: 'view', session: reduced.menu.info().session, view});
  assert.equal(reduced.canvas.style.transition, 'none');
  const slow = rig(); slow.menu.start(null);
  slow.timers[0].fn();
  assert.equal(slow.canvas.style.opacity, '', 'revealed without a view after the give-up time');
});

const shotView = (id, ending = false) => ({...view, menuView: {shot: {id}, age: 0, ending}});

test('a change of shot dips the canvas only: out when announced, in with the new shot; a plain cut with reduced motion', () => {
  const r = rig(); r.menu.start(null);
  const worker = r.workers[0], session = r.menu.info().session, draw = v => r.send(worker, {type: 'view', session, view: v});
  draw(shotView(1)); assert.equal(r.canvas.style.opacity, '');
  draw(shotView(1, true)); assert.equal(r.canvas.style.opacity, '0');
  draw(shotView(2)); assert.equal(r.canvas.style.opacity, '');
  assert.equal(r.menu.info().shots, 2);
  const calm = rig({reduced: true}); calm.menu.start(null);
  const say = v => calm.send(calm.workers[0], {type: 'view', session: calm.menu.info().session, view: v});
  say(shotView(1)); say(shotView(1, true));
  assert.equal(calm.canvas.style.opacity, '');
  assert.equal(calm.canvas.style.transition, 'none');
});

test('a change of shot after stop is ignored and leaves the canvas visible', () => {
  const r = rig(); r.menu.start(null);
  const session = r.menu.info().session, handler = r.workers[0].onmessage;
  handler({data: {type: 'view', session, request: 1, view: shotView(1)}});
  handler({data: {type: 'view', session, request: 1, view: shotView(1, true)}});
  r.menu.stop();
  assert.equal(r.canvas.style.opacity, '');
  const before = r.updates.length;
  handler({data: {type: 'view', session, request: 1, view: shotView(2)}});
  assert.equal(r.updates.length, before);
  assert.equal(r.canvas.style.opacity, '');
});

test('views of the previous pilot are not drawn after a change, and the warm-up before the roster draws nothing', () => {
  const r = rig(); r.menu.start();
  const worker = r.workers[0], session = r.menu.info().session;
  r.send(worker, {type: 'view', session, view});
  assert.equal(r.updates.length, 0, 'no pilot chosen yet');
  r.menu.start({id: 'p1', systemId: 'narn'});
  r.send(worker, {type: 'view', session, request: 1, view});
  assert.equal(r.updates.length, 0, 'the view answers the warm-up, not the pilot');
  assert.equal(r.canvas.style.opacity, '0');
  r.send(worker, {type: 'view', session, view});
  assert.equal(r.updates.length, 1);
});
