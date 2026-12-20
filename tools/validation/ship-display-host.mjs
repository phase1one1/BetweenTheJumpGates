// Staging host for ship-display-edge.mjs (runs under the pinned Linux Node in WSL, started by startStagingHost).
// Only the pilot's starting state is set; damage, scars and the defeat sequence come from the real sim paths.
// Commands: lowShield, recover, whiteStar, damage, repair, raiders, blast.
import {serveStaging} from './lib/host.mjs';
import {createDrone,combatSystems} from '../../packages/sim/flight-combat.mjs';
import {describeLoadout} from '../../packages/sim/flight-content.mjs';
import {enqueueShipBlast} from '../../packages/sim/ship-blast.mjs';

const calm=(pilot,extra={})=>Object.assign(pilot,{shieldDelay:0,disabled:false,trainingRecoverySeconds:0,...extra});
await serveStaging({
  commands: {
    // Shields at 20 %, hull untouched: the low-condition alarm must sound for shields alone.
    lowShield(cmd, h) {
      const p = h.pilotOf(); h.place(p, 'riftwatch', [0, 0, 3000]);
      calm(p, {shield: p.maxShield * .2, shieldDelay: 9999});
      return 'shield ' + Math.round(100 * p.shield / p.maxShield) + '%';
    },
    where() { return 'where'; },
    recover(cmd, h) { const p = h.pilotOf(); p.shield = p.maxShield * (cmd.fraction ?? .5); return 'shield ' + Math.round(100 * p.shield / p.maxShield) + '%'; },
    // White Star Ranger fit, a drone 500 m ahead crossing slowly, so a target can be selected and the lead pip drawn.
    whiteStar(cmd, h) {
      const p = h.pilotOf(); h.place(p, 'riftwatch', [0, 0, 3000]);
      Object.assign(p, combatSystems(describeLoadout('white-star-ranger')));
      calm(p);
      const world = h.worldOf(p);
      const drone = createDrone('lead-drone', 'Range drone', 90, 10, 3600, 200, 8);
      Object.assign(drone, {vx: -22, vy: 0, vz: 0, aggressor: null, responseDelay: 9999});
      world.targets.push(drone);
      return 'white star ' + p.loadoutId;
    },
    // Three drones fire on a stripped ship (real NPC fire path) until marks appear on the hull.
    damage(cmd, h) {
      const p = h.pilotOf(); h.place(p, 'riftwatch', [0, 0, 3000]);
      calm(p, {shield: 0, armor: 0, shieldDelay: 9999});
      const world = h.worldOf(p);
      for (const [i, [x, y, z]] of [[45, 19, -140], [-75, 90, -130], [30, 160, 55], [-40, -60, -120]].entries()) {
        const drone = createDrone('scorch-drone-' + i, 'Range drone', p.x + x, p.y + y, p.z + z, 100, 6);
        Object.assign(drone, {aggressor: p.id, responseDelay: 0});
        world.targets.push(drone);
      }
      return 'drones firing';
    },
    // Drones off, hull left damaged (scars stay) so the ship survives for the screenshot.
    ceaseFire(cmd, h) {
      const p = h.pilotOf(), world = h.worldOf(p);
      world.targets = world.targets.filter((t) => !String(t.id).startsWith('scorch-drone-'));
      p.hull = Math.max(1, Math.min(p.hull, p.maxHull * .3));
      p.shieldDelay = 9999; // no repair: the hull stays under the 40 % venting threshold
      return 'drones off';
    },
    // Drones off, then what a port repair does to the hull (see port-services.mjs 'repair').
    repair(cmd, h) {
      const p = h.pilotOf(), world = h.worldOf(p);
      world.targets = world.targets.filter((t) => !String(t.id).startsWith('scorch-drone-'));
      p.hull = p.maxHull; delete p.hullScars; p.armor = p.maxArmor; p.shield = p.maxShield; p.shieldDelay = 0;
      return 'repaired';
    },
    // Three raiders finish a weakened pilot: alarm, critical, evacuation, aftermath.
    raiders(cmd, h) {
      const p = h.pilotOf(); h.place(p, 'riftwatch', [0, 0, 3000]);
      Object.assign(p, {hull: 60, armor: 25, shield: 10, shieldDelay: 60, disabled: false, trainingRecoverySeconds: 0});
      const world = h.worldOf(p);
      for (const [i, dx] of [-60, 0, 60].entries()) {
        const drone = createDrone('raider-' + i, 'Frazi raider ' + (i + 1), dx, 20 * i, 3350, 60, 6);
        Object.assign(drone, {hullId: 'frazi', escortRaider: false, aggressor: p.id, responseDelay: 0, capacitor: 100, yaw: Math.PI, pitch: 0});
        world.targets.push(drone);
      }
      return 'raiders';
    },
    // A wreck goes up next to the pilot after a 3 s fuse (the blast warning).
    blast(cmd, h) {
      const p = h.pilotOf(); h.place(p, 'riftwatch', [0, 0, 3000]);
      calm(p, {hull: p.maxHull});
      enqueueShipBlast(h.worldOf(p), {id: 'wreck-1', name: 'Vorchan wreck', x: p.x + 30, y: p.y, z: p.z + 30, hullId: 'vorchan', kind: 'escort', yaw: 0, pitch: 0, roll: 0}, p.id);
      return 'blast armed';
    },
  },
  view: (h) => {
    const p = h.pilotOf();
    return p && {hull: Math.round(p.hull), maxHull: p.maxHull, shield: Math.round(p.shield), maxShield: p.maxShield, scars: p.hullScars?.length ?? 0, loadout: p.loadoutId, recovery: p.trainingRecoverySeconds};
  },
});
