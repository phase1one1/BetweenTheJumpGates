// Staging host for coop-lane-edge.mjs (runs under Linux Node in WSL): two pilots leave the same gate together and share one beam lane.
// prep: no ambush, loot sites. atGate: every pilot at the gate's staging slot with a course plotted, not yet staged. go: stage them all at once.
// lane: who shares which instance. Nothing here injects client data: each page reads its real snapshot.
import {serveStaging} from './lib/host.mjs';
import {plotCourse} from '../../packages/sim/regional.mjs';
import {placeAtSlot} from '../../packages/sim/gate-test-support.mjs';
import {forceAmbush} from '../../packages/sim/hyperspace-ambush.mjs';
import {forceSites} from '../../packages/sim/hyperspace-sites.mjs';

const pilots = (h) => [...h.region.values()].flatMap((w) => [...w.pilots.values()].filter((p) => p.account).map((p) => ({p, w})));
await serveStaging({
  commands: {
    prep(cmd) { forceAmbush('none'); forceSites('loot'); return 'prepared'; },
    atGate(cmd, h) {
      const all = pilots(h);
      for (const [index, {p, w}] of all.entries()) {
        if (!plotCourse(w, p.id, {destination: cmd.destination ?? 'gorash'})) return 'no course for ' + p.id;
        placeAtSlot(w, p);
        p.gateStage.staged = false;
        p.x += index * 60;
        Object.assign(p, {vx: 0, vy: 0, vz: 0, speed: 0});
      }
      return all.length + ' at the gate';
    },
    go(cmd, h) { for (const {p} of pilots(h)) if (p.gateStage) p.gateStage.staged = true; return 'staged'; },
    lane(cmd, h) { return pilots(h).map(({p}) => ({id: p.id, instance: p.hyper?.instance ?? null, state: p.hyper?.state ?? null})); },
  },
});
