// Staging host for outfitter-installed-edge.mjs (runs under Linux Node in WSL, started by startStagingHost).
// Command "stock" (pilot docked): a Unique Regime boarding squad is fitted in the marines slot through the real fit order, and a loose
// regular squad, a loose Test-mode Ablative plating and a normally bought Ablative plating are put in the ship locker.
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
      pilot.account.items=[hardwareInstance(grade('regimeMarines_u'),'squad-unique'),hardwareInstance(grade('regimeMarines'),'squad-regular'),
        {...hardwareInstance(grade('ablativePlating'),'plate-test'),purchasePriceCr:0,testModePurchase:true},
        {...hardwareInstance(grade('ablativePlating'),'plate-bought'),purchasePriceCr:400},hardwareInstance(grade('regimeMarines'),'squad-parked')];
      // Owner, 2026-11-27: gear fitted to a parked ship is hidden from the Ship locker.
      pilot.account.parkedShips=[...(pilot.account.parkedShips??[]),{loadoutId:pilot.loadoutId,hardwareMounts:{marines:{itemId:'squad-parked'}}}];
      shipShopOrder(pilot,{action:'fitItem',itemId:'squad-unique'},testHangar(portById.get(pilot.portId).services),world.systemId,world);
      return 'stocked: '+pilot.account.receipt+' '+JSON.stringify(Object.keys(pilot.account.hardwareMounts??{}));
    },
  },
  view: (h) => { const p = h.pilotOf?.(); return p && {items: p.account.items?.map(i => i.id), credits: p.account.credits, mounts: Object.fromEntries(Object.entries(p.account.hardwareMounts??{}).map(([k,v])=>[k,v.itemId]))}; },
});
