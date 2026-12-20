// Staging host for outfitter-swap-edge.mjs (runs under Linux Node in WSL, started by startStagingHost).
// Command "stock" (pilot docked): a Unique House twin core is fitted in the reactor slot through the real fit order (the factory reactor goes to
// the locker), and a spare Rare fusion core sits loose in the ship locker.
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
      pilot.account.items=[hardwareInstance(grade('houseReactor_u'),'core-unique'),hardwareInstance(grade('fusionReactor_r1'),'core-spare')];
      shipShopOrder(pilot,{action:'fitItem',itemId:'core-unique'},testHangar(portById.get(pilot.portId).services),world.systemId,world);
      return 'stocked: '+pilot.account.receipt+' '+JSON.stringify(Object.keys(pilot.account.hardwareMounts??{}));
    },
  },
  view: (h) => { const p = h.pilotOf?.(); return p && {items: p.account.items?.map(i => i.id), credits: p.account.credits, mounts: Object.fromEntries(Object.entries(p.account.hardwareMounts??{}).map(([k,v])=>[k,v.itemId]))}; },
});
