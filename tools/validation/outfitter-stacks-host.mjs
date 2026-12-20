// Staging host for outfitter-stacks-edge.mjs (runs under Linux Node in WSL, started by startStagingHost).
// Command "stock": puts two identical regular Courier vector drives, one Rare and one Unique of the same outfit into the pilot's ship locker.
import {serveStaging} from './lib/host.mjs';
import {hardwareGrades,hardwareInstance} from '../../packages/sim/hardware-inventory.mjs';
const grade=id=>hardwareGrades().find(entry=>entry.id===id);
await serveStaging({
  commands: {
    where() { return 'where'; },
    async stock(cmd, h) {
      await h.find();
      const pilot=h.pilotOf();if(!pilot)return 'no pilot';
      pilot.account.items=[hardwareInstance(grade('courierDrive'),'stack-a'),hardwareInstance(grade('courierDrive'),'stack-b'),
        hardwareInstance(grade('courierDrive_r1'),'rare-a'),hardwareInstance(grade('courierDrive_u'),'unique-a')];
      return 'stocked';
    },
  },
  view: (h) => { const p = h.pilotOf?.(); return p && {items: p.account.items?.map(i => i.id), credits: p.account.credits}; },
});
