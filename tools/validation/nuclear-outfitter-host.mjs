// Staging host for nuclear-outfitter-edge.mjs: puts a regular and a Unique (The Long Night) Anvil launcher into the pilot's ship locker.
import {serveStaging} from './lib/host.mjs';
import {hardwareGrades,hardwareInstance} from '../../packages/sim/hardware-inventory.mjs';
const grade=id=>hardwareGrades().find(entry=>entry.id===id);
await serveStaging({
  commands: {
    async stock(cmd, h) {
      await h.find();
      const pilot=h.pilotOf();if(!pilot)return 'no pilot';
      pilot.account.items=[hardwareInstance(grade('heavyLauncher'),'anvil-a'),hardwareInstance(grade('heavyLauncher_u'),'anvil-unique')];
      return 'stocked';
    },
  },
  view: (h) => { const p = h.pilotOf?.(); return p && {items: p.account.items?.map(i => i.id)}; },
});
