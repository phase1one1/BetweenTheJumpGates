// Staging host for outfitter-scroll-edge.mjs (runs under Linux Node in WSL). Commands:
// dock: turn Test mode on in every system and dock every joined pilot at Epsilon station.
import {serveStaging} from './lib/host.mjs';
await serveStaging({
  commands: {
    dock(cmd, h) {
      h.region.testMode = true;
      for (const w of h.region.values()) w.testMode = true;
      const pilots = [...h.region.values()].flatMap((w) => [...w.pilots.values()]).filter((p) => p.account);
      for (const p of pilots) { h.place(p, 'epsilon', [0, 0, 0], {portId: 'station'}); p.account.credits = 5000; }
      return pilots.length;
    },
    // Size of one state snapshot (JSON bytes) for every docked pilot, with Test mode as set now: total and the biggest keys.
    async measure(cmd, h) {
      const {regionalState} = await import('../../packages/sim/regional.mjs');
      for (const w of h.region.values()) w.testMode = !!cmd.testMode;
      const out = [];
      for (const [id] of [...h.region.values()].flatMap((w) => [...w.pilots]).filter(([, p]) => p.account)) {
        const state = regionalState(h.region, id);
        const parts = Object.entries(state).map(([k, v]) => [k, JSON.stringify(v)?.length ?? 0]).sort((x, y) => y[1] - x[1]);
        out.push({total: JSON.stringify(state).length, top: parts.slice(0, 6)});
      }
      return out;
    },
  },
  view: (h) => ({testMode: h.region?.testMode}),
});
