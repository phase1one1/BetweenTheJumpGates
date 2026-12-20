// Staging host for outfitter-refusal-edge.mjs (Linux Node in WSL). "stock": a Unique squad is fitted and a loose squad is in the locker.
// "broke": credits to 0, so the custody fee makes the server refuse an order the client still offers.
import {serveStaging} from './lib/host.mjs';
import {hardwareGrades,hardwareInstance} from '../../packages/sim/hardware-inventory.mjs';
import {shipShopOrder,testHangar} from '../../packages/sim/ship-shop.mjs';
import {portById} from '../../packages/sim/port-services.mjs';
const grade=id=>hardwareGrades().find(entry=>entry.id===id);
await serveStaging({
  commands: {
    where() { return 'where'; },
    async stock(cmd, h) {
      await h.find();
      const pilot=h.pilotOf();if(!pilot)return 'no pilot';
      const world=h.worldOf(pilot);
      pilot.account.items=[hardwareInstance(grade('regimeMarines_u'),'squad-unique'),hardwareInstance(grade('regimeMarines'),'squad-regular')];
      shipShopOrder(pilot,{action:'fitItem',itemId:'squad-unique'},testHangar(portById.get(pilot.portId).services),world.systemId,world);
      return 'stocked: '+pilot.account.receipt;
    },
    async broke(cmd, h) { await h.find(); const pilot=h.pilotOf(); if(!pilot) return 'no pilot'; pilot.account.credits=0; return 'broke'; },
  },
  view: (h) => { const p = h.pilotOf?.(); return p && {items: p.account.items?.map(i => i.id), credits: p.account.credits}; },
});
