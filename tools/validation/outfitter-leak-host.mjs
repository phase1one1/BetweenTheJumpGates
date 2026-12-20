// Staging host for outfitter-leak-edge.mjs (Linux Node in WSL, started by startStagingHost).
// dock: Test mode on, pilot docked at Epsilon station. stock: the pilot flies a White Star with a crowded ship locker and Bonded Storage.
import {serveStaging} from './lib/host.mjs';
import {hardwareGrades,hardwareInstance} from '../../packages/sim/hardware-inventory.mjs';
await serveStaging({
  commands: {
    dock(cmd, h) {
      h.region.testMode = true;
      for (const w of h.region.values()) w.testMode = true;
      const pilots = [...h.region.values()].flatMap((w) => [...w.pilots.values()]).filter((p) => p.account);
      for (const p of pilots) { h.place(p, 'epsilon', [0, 0, 0], {portId: 'station'}); p.account.credits = 5000; }
      return pilots.length;
    },
    // Size of one state snapshot (JSON bytes) per key and per pilot.account key, for the docked pilot.
    async parts(cmd, h) {
      const {regionalState} = await import('../../packages/sim/regional.mjs');
      const pilot = h.pilotOf(); const state = regionalState(h.region, pilot.id);
      const size = (o) => Object.entries(o ?? {}).map(([k, v]) => [k, JSON.stringify(v)?.length ?? 0]).sort((x, y) => y[1] - x[1]).slice(0, 8);
      const mine = state.pilots?.find?.((p) => p.id === pilot.id);
      return {total: JSON.stringify(state).length, top: size(state), account: size(mine?.account), pilotKeys: size(mine)};
    },
    stock(cmd, h) {
      const pilot = h.pilotOf(); if (!pilot) return 'no pilot';
      pilot.loadoutId = 'white-star-ranger'; pilot.hullId = 'white-star';
      const grades = hardwareGrades().filter((g) => !g.permit);
      const make = (n, tag) => Array.from({length: n}, (_, i) => hardwareInstance(grades[(i * 7 + (tag === 'b' ? 3 : 0)) % grades.length], tag + '-item-' + i));
      pilot.account.items = make(cmd.loose ?? 40, 'l');
      pilot.account.bondedStorage = {version: 1, revision: 1, lastSeq: 0, items: make(cmd.bonded ?? 34, 'b')};
      return 'stocked ' + pilot.account.items.length + ' ' + pilot.account.bondedStorage.items.length;
    },
  },
  view: (h) => { const p = h.pilotOf?.(); return p && {loadout: p.loadoutId, items: p.account.items?.length, bonded: p.account.bondedStorage?.items?.length}; },
});
