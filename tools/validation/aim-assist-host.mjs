// Staging host for aim-assist-edge.mjs (runs under Linux Node in WSL, started by startStagingHost).
// Args: <port> <staticRoot> <address> <controlDir>.
// Commands: stage (place the joined pilot in riftwatch facing a training drone 800 m dead ahead), yaw {deg} (turn the nose off the
// drone), assist {on} (the host setting, as the host checkbox would set it: region.aimAssist).
import {serveStaging} from './lib/host.mjs';
import {createDrone} from '../../packages/sim/flight-combat.mjs';
import {describeLoadout} from '../../packages/sim/flight-content.mjs';

let drone;
await serveStaging({
  commands: {
    stage(cmd, h) {
      const pilot = h.pilotOf();
      // cmd.fit: fly this loadout (a projectile primary for the lead rule, a beam primary with a guided secondary for the beam rule).
      if (cmd.fit) { const fit = describeLoadout(cmd.fit); pilot.hullId = fit.hullId; pilot.loadoutId = fit.id; }
      h.place(pilot, 'riftwatch', [0, 0, 3000]);
      const world = h.worldOf(pilot);
      world.targets = world.targets.filter((t) => t.id !== 'aim-drone');
      drone = createDrone('aim-drone', 'Aim drone', 0, 0, 3800, 1e6, 14);
      world.targets.push(drone);
      return 'staged';
    },
    yaw(cmd, h) { const p = h.pilotOf(); p.yaw = (cmd.deg * Math.PI) / 180; p.pitch = ((cmd.pitchDeg ?? 0) * Math.PI) / 180; p.vx = p.vy = p.vz = 0; p.speed = 0; return 'yaw ' + cmd.deg; },
    probe() { return 'ok'; },
    assist(cmd, h) { h.region.aimAssist = cmd.on === true; return 'assist ' + h.region.aimAssist; },
  },
  view: (h) => {
    const p = h.pilotOf();
    return p && {yawDeg: Math.round((p.yaw * 180) / Math.PI * 1000) / 1000, loadoutId: p.loadoutId, aimAssist: h.region.aimAssist !== false};
  },
});
