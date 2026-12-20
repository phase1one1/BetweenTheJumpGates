// Web Worker for the menu's living system: runs the real region simulation with no pilots (createMenuSim, home-view.mjs) and posts
// filtered snapshots to the page. The page never runs the simulation.
// Messages in:  {type:'start'|'pilot', session, request, row, hullId, reduced}  {type:'pause'}  {type:'resume'}  {type:'stop'}
// Messages out: {type:'view', session, request, view, stats}  {type:'error', session, message}
// `row` is the selected roster row ({systemId, portId, ...}) or null; `request` is echoed so the page can tell which choice a view answers. A failure is reported once and the worker goes quiet.
import {createRegion} from '../../packages/sim/regional.mjs';
import {createMenuSim} from './home-view.mjs';

const STEP = 1 / 30;
let region, sim, session = 0, request = 0, timer = 0, paused = false, last = 0, owed = 0;
const costs = [];

function post() {
  const sorted = [...costs].sort((a, b) => a - b);
  postMessage({type: 'view', session, request, view: sim.frame(), stats: {median: sorted[sorted.length >> 1] ?? 0, p95: sorted[Math.floor(sorted.length * .95)] ?? 0, n: costs.length}});
}

function select(message) {
  request = message.request;
  sim.select(message.row ?? null, {hullId: message.hullId, reduced: !!message.reduced});
  last = performance.now(); owed = 0;
  post();
}

function fail(error) {
  clearInterval(timer);
  postMessage({type: 'error', session, message: String(error?.message ?? error)});
}

function pump() {
  if (paused || !sim) return;
  const now = performance.now();
  owed = Math.min(owed + (now - last) / 1000, .25);
  last = now;
  try {
    while (owed >= STEP) {
      const began = performance.now();
      sim.step(STEP);
      costs.push(performance.now() - began);
      if (costs.length > 300) costs.shift();
      owed -= STEP;
    }
    post();
  } catch (error) { fail(error); }
}

self.onmessage = event => {
  const message = event.data ?? {};
  try {
    if (message.type === 'start') {
      clearInterval(timer);
      session = message.session;
      region ??= createRegion();
      sim = createMenuSim({region});
      paused = false;
      select(message);
      timer = setInterval(pump, 1000 / 30);
    } else if (message.type === 'pilot') {
      if (sim) select(message);
    } else if (message.type === 'pause') {
      paused = true;
    } else if (message.type === 'resume') {
      paused = false; last = performance.now(); owed = 0;
    } else if (message.type === 'stop') {
      clearInterval(timer); sim = region = undefined;
    }
  } catch (error) { fail(error); }
};
