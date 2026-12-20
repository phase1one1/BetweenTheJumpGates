// Staging host for shipyard-trade-edge.mjs (runs under Linux Node in WSL, started by startStagingHost).
// Staging docks the pilot at Babylon 5, sets credits and hull condition, and can fill the locker and fit an auxiliary so a trade-in
// would overfill it. The Shipyard quote, the trade and the receipt are the real paths.
import {serveStaging} from './lib/host.mjs';
import {storageStatus} from '../../packages/sim/outfit-storage.mjs';
import {gearTemplates} from '../../packages/sim/loot-items.mjs';

const site=(h,systemId,siteId)=>h.region.get(systemId).sites.find(entry=>entry.id===siteId);
await serveStaging({
  commands: {
    dock(cmd, h) {const s=site(h,cmd.systemId,cmd.siteId);h.place(h.pilotOf(),cmd.systemId,[s.x,s.y,s.z],{portId:cmd.siteId});return 'docked';},
    condition(cmd, h) {const p=h.pilotOf();p.account.credits=cmd.credits;p.hull=p.maxHull*cmd.hull;return 'hull '+cmd.hull;},
    // Fit a Unique auxiliary and fill the locker to the brim, so trading in drops the auxiliary past capacity.
    fullLocker(cmd, h) {
      const p=h.pilotOf(),a=p.account,design=gearTemplates.find(g=>g.uniqueName)??gearTemplates[0];
      const aux={id:'aux-staged',template:design.template,name:design.uniqueName??design.name,category:design.category,rarity:'Unique',tradeable:true,stat:design.baseStat,namedId:design.namedId};
      a.items=[...(a.items??[]),aux];a.installedItemId=aux.id;
      a.items.push({id:'ballast-staged',template:'staged-ballast',name:'Salvaged plating',category:'cargo',tradeable:true,massKg:storageStatus(p).remainingKg+cmd.extraKg});
      return 'locker '+JSON.stringify(storageStatus(p));
    },
  },
  view: h => {const p=h.pilotOf();return p&&{docked:p.docked,portId:p.portId,hullId:p.hullId,receipt:p.account.receipt};},
});
