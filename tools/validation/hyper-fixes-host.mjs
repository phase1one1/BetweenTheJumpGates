// Staging host for hyper-phase-a-edge.mjs (runs under Linux Node in WSL). enter: plots a real course and stages the pilot at the gate.
// seek: moves the member along the route (real member state). offset: sets the lateral distance off the beam in metres.
import {serveStaging} from './lib/host.mjs';
import {plotCourse} from '../../packages/sim/regional.mjs';
import {placeAtSlot} from '../../packages/sim/gate-test-support.mjs';
await serveStaging({
  commands: {
    enter(cmd, h) {
      const pilot = h.pilotOf(), world = h.worldOf(pilot);
      if (!plotCourse(world, pilot.id, {destination: cmd.destination ?? 'minbar'})) return 'no course';
      placeAtSlot(world, pilot); pilot.gateStage.staged = true;
      return 'entering';
    },
    seek(cmd, h) {
      const pilot = h.pilotOf(), m = pilot.hyper; if (!m) return 'not in lane';
      m.s = Math.round(cmd.milli); m.carry = 0; m.node = cmd.node ?? m.node;
      return 'sought';
    },
    offset(cmd, h) {
      const pilot = h.pilotOf(), m = pilot.hyper; if (!m?.ship) return 'not in lane';
      m.ship.x = cmd.x; m.ship.y = cmd.y ?? 0; m.ship.vx = 0; m.ship.vy = 0;
      return 'offset';
    },
  },
  view: (h) => { const p = h.pilotOf(); return p && {hyper: !!p.hyper, s: p.hyper?.s, carry: p.hyper?.carry, zone: p.hyper?.zone, x: p.hyper?.ship?.x, node: p.hyper?.node, sys: h.worldOf(p)?.systemId ?? null, px: Math.round(p.x), pz: Math.round(p.z)}; },
});
