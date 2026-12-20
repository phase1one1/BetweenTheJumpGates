// Staging host for missile-lock-edge.mjs (runs under Linux Node in WSL, started by startStagingHost).
// Commands: lock (pins N hostile missiles locked on the pilot: speed 0, so they stay at the staged range), clear.
import {serveStaging} from './lib/host.mjs';
const pins = new Map();
const stop = () => { for (const t of pins.values()) clearInterval(t); pins.clear(); };
await serveStaging({
  commands: {
    lock(cmd, h) {
      stop();
      const p = h.pilotOf(); h.place(p, 'riftwatch', [0, 0, 3000]);
      const w = h.worldOf(p);
      (cmd.ranges ?? [1200]).forEach((range, i) => {
        const shot = {id: ++w.serial, ownerId: 'staged-raider-' + i, weaponId: 'seeker', primitive: 'guided_projectile', kind: 'missile',
          x: p.x, y: p.y, z: p.z + (i % 2 ? -range : range), yaw: 0, pitch: 0, direction: {x: 0, y: 0, z: 1}, speed: 0,
          range: 1e6, traveled: 0, life: 0, lockId: p.id, impact: false, birthTick: w.tick};
        w.shots.push(shot);
        pins.set(shot.id, setInterval(() => { shot.traveled = 0; shot.speed = 0; if (!w.shots.includes(shot)) w.shots.push(shot); }, 33));
      });
      return 'locked ' + (cmd.ranges ?? [1200]).length;
    },
    clear(cmd, h) { stop(); const w = h.worldOf(h.pilotOf()); w.shots = w.shots.filter((s) => !String(s.ownerId).startsWith('staged-raider')); return 'cleared'; },
  },
  view: (h) => { const p = h.pilotOf(); return p && {shots: h.worldOf(p)?.shots.length}; },
});
