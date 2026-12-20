// Staging host for client-soak-edge.mjs (Linux Node in WSL, started by startStagingHost). Real sim paths only; a command stages a scene, never fakes a result.
// dock {system}: Test mode on, pilot docked at Epsilon station with a crowded locker, Bonded Storage and credits (a pilot keeps its real account).
// arena {system, n}: pilot undocked in open space (default Epsilon, 3000 m from the station) with n fresh starfury raiders 700-1500 m ahead; the pilot's shields stay topped up.
// missile: a real Anvil round (heavyGuided) toward the nearest raider; the sim resolves the hit, area blast, kill and wreck.
import {serveStaging} from './lib/host.mjs';
import {weapons} from '../../packages/sim/flight-content.mjs';
import {fleetFits} from '../../packages/sim/faction-fleet.mjs';
import {hardwareGrades,hardwareInstance} from '../../packages/sim/hardware-inventory.mjs';

let serial = 0, pin = null;
const craft = (x, y, z) => {
  const fit = fleetFits.starfury;
  return {id: 'soak-raider-' + (++serial), kind: 'raider', ambush: true, hullId: 'starfury', name: 'Practice starfury', faction: 'earth', x, y, z, yaw: Math.PI, pitch: 0, roll: 0, vx: 0, vy: 0, vz: 0,
    hull: fit.hull, maxHull: fit.hull, armor: fit.armor, maxArmor: fit.armor, shield: fit.shield, maxShield: fit.shield, aggressor: null, alertSeconds: 0, responseDelay: 0, capacitor: 100};
};
const make = (n, tag) => { const grades = hardwareGrades().filter((g) => !g.permit); return Array.from({length: n}, (_, i) => hardwareInstance(grades[(i * 7 + (tag === 'b' ? 3 : 0)) % grades.length], tag + '-item-' + i)); };
await serveStaging({
  commands: {
    dock(cmd, h) {
      const pilot = h.pilotOf();
      h.region.testMode = true;
      for (const w of h.region.values()) w.testMode = true;
      h.place(pilot, 'epsilon', [0, 0, 0], {portId: 'station'});
      pilot.account.credits = 50000;
      if (!pilot.account.items?.length) { pilot.account.items = make(30, 'l'); pilot.account.bondedStorage = {version: 1, revision: 1, lastSeq: 0, items: make(24, 'b')}; }
      return 'docked';
    },
    arena(cmd, h) {
      const pilot = h.pilotOf(), system = cmd.system ?? 'epsilon';
      h.place(pilot, system, [0, 0, 3000]);
      const w = h.worldOf(pilot);
      w.raiders ??= [];
      w.raiders = w.raiders.filter((r) => !r.destroyed).slice(-6);
      for (let i = 0; i < (cmd.n ?? 4); i++) w.raiders.push(craft((i - 1.5) * 150, (i % 2) * 60, 3700 + i * 200));
      clearInterval(pin);
      pin = setInterval(() => { const p = h.pilotOf(); if (p) Object.assign(p, {capacitor: 100, shield: 1e6, maxShield: 1e6}); }, 100);
      return 'arena ' + w.raiders.length;
    },
    missile(cmd, h) {
      const pilot = h.pilotOf(), w = h.worldOf(pilot), weapon = weapons.heavyGuided;
      const target = (w.raiders ?? []).filter((r) => !r.destroyed).sort((a, b) => Math.hypot(a.x - pilot.x, a.z - pilot.z) - Math.hypot(b.x - pilot.x, b.z - pilot.z))[0];
      if (!target) return 'no target';
      const dx = target.x - pilot.x, dy = target.y - pilot.y, dz = target.z - pilot.z, d = Math.hypot(dx, dy, dz) || 1;
      w.shots.push({id: ++w.serial, ownerId: pilot.id, weaponId: 'heavyGuided', primitive: 'guided_projectile', kind: 'missile', x: pilot.x, y: pilot.y, z: pilot.z + 20, yaw: pilot.yaw, pitch: 0, roll: 0,
        direction: {x: dx / d, y: dy / d, z: dz / d}, speed: weapon.speed, launchSpeed: weapon.speed, range: weapon.range, traveled: 0, life: 0, lockId: target.id, impact: false, birthTick: w.tick,
        interceptHealth: 2, licenses: undefined, damage: weapon.damage, ownerGeneration: pilot.account.shipGeneration || 0});
      return 'fired at ' + Math.round(d);
    },
  },
  view: (h) => { const p = h.pilotOf?.(), w = p && h.worldOf(p); return w && {tick: w.tick, raiders: w.raiders?.length, shots: w.shots.length, impacts: w.impacts.length}; },
});
