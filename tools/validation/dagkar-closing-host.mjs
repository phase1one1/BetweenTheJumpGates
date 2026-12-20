// Staging host for dagkar-closing-edge.mjs (runs under Linux Node in WSL, started by startStagingHost).
// Commands: stage (places the pilot in riftwatch and spawns one hostile Dag'Kar 3.6 km ahead through the real mission spawn effect, set on the pilot),
// report ({dist, mainAmmo, speed}). The pilot is kept at full health and does not move, so the frames show only the Dag'Kar's movement.
import {serveStaging} from './lib/host.mjs';
import {applyMissionEffect} from '../../packages/sim/mission-scenarios.mjs';

let world = null, pilot = null, timer = null;
const ship = () => world?.traffic.find((s) => s.name === 'Dagkar test');
await serveStaging({
  commands: {
    stage(cmd, h) {
      pilot = h.pilotOf();
      h.place(pilot, 'riftwatch', [0, 0, 3000]);
      world = h.worldOf(pilot);
      world.traffic = []; world.ambientTraffic = []; world.targets = [];
      const run = {id: 'dk-1', groups: {}, receipts: [], members: []};
      applyMissionEffect(h.region, {flags: {}, year: 2260, completed: []}, run, {type: 'spawn', group: 'g', systemId: 'riftwatch',
        position: [pilot.x, pilot.y, pilot.z + 3600], ships: [{hullId: 'dagkar', name: 'Dagkar test', role: 'attacker', tier: 'standard'}], hostile: true}, 'r1');
      const s = ship();
      Object.assign(s, {aggressor: pilot.id, alertSeconds: 3600});
      clearInterval(timer);
      timer = setInterval(() => { Object.assign(pilot, {hull: pilot.maxHull, armor: pilot.maxArmor, shield: pilot.maxShield}); }, 200);
      return s ? 'spawned' : 'missing';
    },
    report() { return 'report'; },
  },
  view: () => {
    const s = ship();
    return s && pilot && {dist: Math.round(Math.hypot(s.x - pilot.x, s.y - pilot.y, s.z - pilot.z)), mainAmmo: s.mainAmmo ?? null, speed: Math.round(s.speed ?? 0)};
  },
});
