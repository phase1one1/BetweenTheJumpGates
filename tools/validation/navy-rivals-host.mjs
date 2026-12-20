// Staging host for navy-rivals-edge.mjs (Linux Node in WSL, started by startStagingHost).
// stage: year 2259, pilot in kar_desh_belt, a Narn G'Quan and a Centauri Vorchan placed ahead as ordinary world.traffic ships, 1.2 km apart.
// report: distance between them, hull fractions, targets. The pilot is kept healthy and does not move.
import {serveStaging} from './lib/host.mjs';
import {member} from '../../packages/sim/faction-fleet.mjs';
import {crewShip} from '../../packages/sim/npc-pilots.mjs';
import {commissionCaptain} from '../../packages/sim/npc-captains.mjs';

let world = null, pilot = null, timer = null, narn = null, centauri = null;
const frac = (s) => s && Math.round(100 * (s.hull + s.armor + s.shield) / (s.maxHull + s.maxArmor + s.maxShield));
await serveStaging({
  commands: {
    stage(cmd, h) {
      pilot = h.pilotOf();
      (h.region.missionGraph ??= {flags: {}, resolved: []}).year = 2259;
      h.place(pilot, 'kar_desh_belt', [1500, 0, -200]);
      world = h.worldOf(pilot);
      world.traffic = []; world.ambientTraffic = []; world.targets = []; world.raiders = []; world.fleetWaves = [];
      const make = (id, hullId, faction, x, yaw) => {
        const c = member(id, hullId, id === 'narn-gquan' ? "Narn G'Quan" : 'Centauri Vorchan');
        Object.assign(c, {x: pilot.x + x, y: pilot.y, z: pilot.z + 1400, yaw, fleetFaction: faction, faction, kind: 'escort'});
        crewShip(c, faction); commissionCaptain(c, 'civilian', () => .5, 'standard', 'kar_desh_belt');
        world.traffic.push(c); return c;
      };
      narn = make('narn-gquan', 'gquan', 'narn', -600, Math.PI / 2);
      centauri = make('centauri-vorchan', 'vorchan', 'centauri', 600, -Math.PI / 2);
      clearInterval(timer);
      timer = setInterval(() => { Object.assign(pilot, {hull: pilot.maxHull, armor: pilot.maxArmor, shield: pilot.maxShield}); }, 200);
      return 'staged';
    },
    report() { return 'report'; },
  },
  view: () => narn && centauri && {gap: Math.round(Math.hypot(narn.x - centauri.x, narn.y - centauri.y, narn.z - centauri.z)),
    narn: frac(narn), centauri: frac(centauri), narnTarget: narn.npcTarget ?? null, centauriTarget: centauri.npcTarget ?? null},
});
