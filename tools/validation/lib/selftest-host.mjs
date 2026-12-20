// Minimal staging host for selftest.mjs and a template for your own *-host.mjs (runs under Linux Node in WSL, started by startStagingHost).
// Args: <port> <staticRoot> <address> <controlDir>. Commands: move (places the pilot 3 km out in riftwatch), where.
import {serveStaging} from './host.mjs';
await serveStaging({
  commands: {
    move(cmd, h) { h.place(h.pilotOf(), 'riftwatch', [0, 0, 3000]); return 'moved'; },
    where() { return 'where'; },
  },
  view: (h) => { const p = h.pilotOf(); return p && {x: Math.round(p.x), z: Math.round(p.z), hull: Math.round(p.hull)}; },
});
