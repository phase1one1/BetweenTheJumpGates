// Staging host for navy-hostility-edge.mjs (runs under the pinned Linux Node in WSL, started by startStagingHost).
// Commands: standings (Earth 41, Minbari 45, Narn -30 on the joined pilot: red Narn systems, green Earth and Minbari ones, the rest blue),
// alert (a Narn Frazi 2 km ahead of the pilot spots them through the real acquirePilotTarget, so the combat alert carries the reason).
import {serveStaging} from './lib/host.mjs';
import {acquirePilotTarget} from '../../packages/sim/npc-engagement.mjs';
import {trafficWeapon} from '../../packages/sim/flight-traffic.mjs';

await serveStaging({
  view: (h) => { const p = h.pilotOf(); return p && {standing: p.account.missionStanding, aggressors: h.worldOf(p)?.traffic?.filter((c) => c.aggressor).map((c) => [c.name, c.hostileReason])}; },
  commands: {
    standings(cmd, h) { h.pilotOf().account.missionStanding = {earth: 41, minbari: 45, narn: -30}; return 'set'; },
    alert(cmd, h) {
      const pilot = h.pilotOf();
      h.place(pilot, 'riftwatch', [0, 0, 3000], {yaw: 0});
      const world = h.worldOf(pilot);
      const craft = {id: 'narn-frazi', name: 'Narn Frazi', kind: 'escort', faction: 'narn', fleetFaction: 'narn', hullId: 'frazi', maxHull: 200, hull: 200,
        maxShield: 0, shield: 0, maxArmor: 0, armor: 0, x: 0, y: 0, z: 5000, yaw: Math.PI, aggressor: null, alertSeconds: 0, responseDelay: 0};
      world.traffic.push(craft);
      if (!acquirePilotTarget(world, craft, trafficWeapon(craft)?.range ?? 3000)) throw new Error('the Frazi did not acquire the pilot');
      return craft.hostileReason;
    },
  },
});
