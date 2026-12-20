// Staging host for music-director-edge.mjs (runs under the pinned Linux Node in WSL, started by startStagingHost).
// Commands: engage (a Narn Frazi 2 km ahead acquires the pilot through the real acquirePilotTarget), calm (it withdraws).
import {serveStaging} from './lib/host.mjs';
import {acquirePilotTarget} from '../../packages/sim/npc-engagement.mjs';
import {trafficWeapon} from '../../packages/sim/flight-traffic.mjs';

await serveStaging({
  view: (h) => { const p = h.pilotOf(); return p && {aggressors: h.worldOf(p)?.traffic?.filter((c) => c.aggressor).map((c) => c.name)}; },
  commands: {
    engage(cmd, h) {
      const pilot = h.pilotOf();
      pilot.account.missionStanding = {...(pilot.account.missionStanding ?? {}), narn: -30};
      h.place(pilot, 'riftwatch', [0, 0, 3000], {yaw: 0});
      const world = h.worldOf(pilot);
      const craft = {id: 'narn-frazi', name: 'Narn Frazi', kind: 'escort', faction: 'narn', fleetFaction: 'narn', hullId: 'frazi', maxHull: 200, hull: 200,
        maxShield: 0, shield: 0, maxArmor: 0, armor: 0, x: 0, y: 0, z: 5000, yaw: Math.PI, aggressor: null, alertSeconds: 0, responseDelay: 0};
      world.traffic.push(craft);
      if (!acquirePilotTarget(world, craft, trafficWeapon(craft)?.range ?? 3000)) throw new Error('the Frazi did not acquire the pilot');
      return craft.hostileReason ?? 'engaged';
    },
    calm(cmd, h) {
      const world = h.worldOf(h.pilotOf());
      world.traffic = world.traffic.filter((c) => c.id !== 'narn-frazi');
      return 'withdrawn';
    },
  },
});
