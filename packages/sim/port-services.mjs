import {goodNews} from './law-notice.mjs';
import {storageChangeAllowed} from './outfit-storage.mjs';
import {inventoryOrder} from './loot-items.mjs';
import {gradeIdOf} from './item-affixes.mjs';
import {collectPrizeCargo,occupiedHold} from './cargo.mjs';
import {commodityOrder,configureMarkets} from './commodity-market.mjs';
import {effectiveMissionStock} from './war-economy.mjs';
import {factoryEquipmentIssued,shipShopOrder,testHangar} from './ship-shop.mjs';
import {eligibleSale,exchangePrice} from './faction-duty.mjs';
import {applyContactLicense} from './contact-relationships.mjs';
import {worldGraph} from './consequences.mjs';
import {galaxyPorts} from './galaxy-sortie.mjs';
import {oreSalePrice,sellOreUnits} from './mining.mjs';
import directory from '../../content/systems/epsilon-ports.json' with {type:'json'};
import region from '../../content/systems/regional-ports.json' with {type:'json'};
import {socialVenues} from '../../content/systems/social-venues.mjs';
import {refitPilot,combatSystems,carryAmmo,carryMountAmmo} from './loadout-swap.mjs';
import {mountMagazine,setMountMagazine} from './mount-controls.mjs';
import {ammunition,baseLoadoutId,describePilotFit,resolvePilotLoadout,addRetrofitLoadoutId,retrofitRecordPositions,retrofitOptions,isRetrofitMountId,hasRetrofitLoadoutMarker,shipSales} from './flight-content.mjs';
import {authorizedLocation,patronRoadOpen} from './location-access.mjs';
import {worldRegions} from './world-region.mjs';
import {serviceFitEarned,serviceFitRequirement} from './service-fit.mjs';
import {retrofitOrder} from './hardpoint-retrofit.mjs';
import {zoneIdsFor} from './consequences.mjs';
import {beaconAmmoId,beaconKit} from './hyperspace-beacons.mjs';
import {clearNavyMark} from './npc-engagement.mjs';
import {unionQuote} from './faction-benefits.mjs';
import {commercialContext} from './commercial-terms.mjs';
import {psiContext,psiServiceMultiplier,psiHoldNotice,settlePsiFine} from './psi-heat.mjs';
import {deliverFleetShip} from './fleet-transport.mjs';
import {clampCapacitor} from './pilot-training-power.mjs';
import {needsRepair,repairPrice} from './repair-price.mjs';
import {groundLookOf,openPort} from './ground-look.mjs';
import {rebuildOrder} from './ground-districts.mjs';

export const {commodity} = directory;
const listed = [...directory.ports.map(port=>({...port,systemId:"epsilon"})), ...region.ports,...galaxyPorts];
// Code that reads "the port" of a system takes the first: a landing site below a galaxy system's station is listed after it.
const beneath = new Set(region.ports.filter(port=>port.kind==='planet'&&galaxyPorts.some(other=>other.systemId===port.systemId)));
export const ports = [...listed.filter(port=>!beneath.has(port)),...beneath];
export const portById = new Map(ports.map(port=>[port.id,port]));
export const portApproach = port => ({id:port.id,name:port.name+' · '+port.berth,kind:'port',surface:port.kind==='planet',...port.approach});
const bars = new Set();
for (const port of ports) {
  if (portById.size !== ports.length || !['station','planet'].includes(port.kind) ||
      !Number.isFinite(port.approach.radius) || port.approach.radius <= 0 || port.approach.reach!==undefined && !(port.approach.reach>=port.approach.radius && port.approach.reach<=2000))
    throw new Error('Invalid port record '+port.id);
  if (port.services.bar) {
    if (bars.has(port.services.bar.name)) throw new Error('Duplicate bar name at '+port.id);
    const venue=socialVenues[port.id];
    if (!venue) throw new Error('Missing social venue at '+port.id);
    port.services.bar.venue=venue;
    bars.add(port.services.bar.name);
  }
}
configureMarkets(ports);

export function openPortAccount() {
  return {credits:120, crates:0, lastOrder:0, receipt:'', pull:{order:0,ambition:0}};
}

// Dealer cards and orders share the same per-unit rounding, including Psi Corps surcharges.
export const ammoUnitPrice=(ammo,hangar)=>hangar.testMode?0:Math.round(ammo.price*(hangar.psiFee??1));

// Nav beacons (hyperspace-beacons.mjs): bought at an Outfitter for a ship with the launcher fitted, at most five carried. They go to the
// ammunition reserve, not to a mount, so the order is its own: {action:'buyBeacons',quantity}.
export function beaconQuote(pilot,hangar,requestedQuantity) {
  const kit=beaconKit(pilot);
  if(!hangar?.rearm || hangar.outfitter===false || !kit.launcher)return;
  const ammo=ammunition[beaconAmmoId];
  if(!ammo)return;
  const held=kit.carried,room=kit.max-held,quantity=requestedQuantity ?? room;
  if(!Number.isSafeInteger(quantity) || quantity<1 || quantity>room)return;
  const unitPrice=ammoUnitPrice(ammo,hangar);
  return {name:ammo.name,quantity,unitPrice,price:quantity*unitPrice,held,room,reserve:kit.reserve};
}

export function rearmQuote(pilot,hangar,requestedQuantity,mountId) {
  if(!hangar?.rearm || hangar.outfitter===false)return;
  const fit=resolvePilotLoadout(pilot);
  const gun=mountId===undefined?fit?.secondary:fit?.weaponGroups.secondary.find(w=>w.mountId===mountId);
  const ammo=ammunition[gun?.ammo];
  if(!ammo)return;
  const missing=gun.rounds-mountMagazine(pilot,fit,gun);
  const quantity=requestedQuantity ?? missing;
  if(!Number.isSafeInteger(quantity) || quantity<1 || quantity>missing)return;
  // P6: the Psi Corps +25% at Earth-held ports (tier 2 or more) reaches rearm as hangar.psiFee, rounded per unit.
  const unitPrice=ammoUnitPrice(ammo,hangar);
  return {name:ammo.name,quantity,unitPrice,price:quantity*unitPrice};
}

export function warrantFine(account,systemId) {
  const heat=account.localHeat?.[systemId] ?? 0;
  return heat>=2 ? heat*25 : 0;
}

// An order id far above the last one would block every later order of that pilot (review SRV-6); ids normally step by one.
export const MAX_ORDER_JUMP=10000;
const nextOrder=(pilot,order)=>!!pilot?.docked && Number.isSafeInteger(order?.id) && order.id>pilot.account.lastOrder && order.id<=(pilot.account.lastOrder??0)+MAX_ORDER_JUMP;
// A room that does not take this order (a mission replay) still answers it, so no button does nothing.
export function refusePortOrder(pilot,order,reason){
  if(!nextOrder(pilot,order))return;
  pilot.account.lastOrder=order.id;pilot.account.receipt=reason;
}
export function serviceOrder(pilot, order, world, context) {
  const testPurchase=world?.testMode && ['buyFleetHull','tradeHull','switchHull','buyOutfit','fitItem','storeItem','storeFactory','swapFactory','rearm','loadReserve','refit','installRetrofit','installRetrofitWeapon','swapRetrofitWeapon','removeRetrofit'].includes(order?.action);
  if (!nextOrder(pilot,order)) return;
  // A refusal always says why: the desk may still show the button for a moment after the port closes.
  if(world?.tradeRestricted && !testPurchase){pilot.account.lastOrder=order.id;pilot.account.receipt='Trade is suspended at this port. Nothing was bought or sold.';return;}
  if(world?.privatePort && !authorizedLocation(pilot.account,world.permit))return;
  // The ancients have left (patron-departure.mjs): their homeworld berths no longer trade. The pilot is moved out on the next tick.
  if(world?.privatePort && !patronRoadOpen(worldRegions.get(world)?.missionGraph,world.permit)){pilot.account.receipt='The '+(world.name||'homeworld')+' berth is closed. Its makers have gone beyond the Rim.';return;}
  const graph=world&&worldGraph(world),listed=world?.privatePort ?? portById.get(pilot.portId),groundLook=graph&&groundLookOf(graph,world.systemId),port=openPort(listed,groundLook);
  if(port?.id!==pilot.portId)return;
  if (!port || (world && world.systemId!==port.systemId)) return;
  if(world?.sites.find(site=>site.id===port.id)?.destroyed){pilot.account.lastOrder=order.id;pilot.account.receipt='This port is out of service. Nothing was bought or sold.';return;}
  const baseServices=testPurchase ? testHangar(port.services) : port.services;
  // P5: effectiveMissionStock is world.missionStock itself unless war intensity 3 adds military outfits as unavailable.
  const stockPolicy=world&&effectiveMissionStock(world);
  const withStock=stockPolicy?{...baseServices,hangar:{...baseServices.hangar,missionStock:stockPolicy}}:baseServices;
  // Faction consequences P3: usable station zones add outfits. Null (no change at all) for every pilot with no grant.
  const zoneIds=withStock.hangar?zoneIdsFor(pilot.account,port.id,world):null;
  const zoned=zoneIds?{...withStock,hangar:{...withStock.hangar,zoneIds}}:withStock;
  const a=pilot.account;
  // P6: tier 2 or more adds 25 percent to repair and rearm at Earth-held ports (safe harbours excluded). The client shows the same price.
  const psiFee=zoned.hangar&&!testPurchase?psiServiceMultiplier(world,pilot):1;
  const priced=psiFee>1?{...zoned,hangar:{...zoned.hangar,psiFee,...(Number.isFinite(zoned.hangar.repair)&&{repair:Math.round(zoned.hangar.repair*psiFee)})}}:zoned;
  const services=testPurchase?priced:unionQuote(priced,a,port.id,commercialContext(a,port.id,port.systemId,world));
  a.lastOrder=order.id;
  if(pilot.psiHoldSeconds>0){a.receipt=psiHoldNotice(pilot);return;}
  // Goods handed over to mend a district of a landing site (ground-districts.mjs).
  const built=rebuildOrder(pilot,order,graph,groundLook?.look);
  if(built){a.receipt=built;return;}
  if(order.action==='deliverFleetShip'){
    a.receipt=deliverFleetShip(worldRegions.get(world),portById,world,pilot,order);return;
  }
  if(retrofitOrder(pilot,order,services,port.systemId))return;
  if(order.action==='claimContactLicense'){
    a.receipt=applyContactLicense(pilot,order.endorsementId,port.systemId,worldGraph(world)??{});
    return;
  }
  if (order.action==='settleWarrant') {
    const fine=warrantFine(a,port.systemId);
    // Any port in the system takes the fine (owner 2026-11-29: the button showed at Vesari, a port with no hangar, and did nothing).
    if (!fine) return;
    if (a.credits<fine) {a.receipt='Insufficient credits to settle the local warrant.';return;}
    a.credits-=fine;a.localHeat[port.systemId]=0;
    if(pilot.replayBaseline)(pilot.replayBaseline.finesPaid??=[]).push(port.systemId);// paid with real credits, so it counts after the replay
    clearNavyMark(world,a,port.systemId);// the owning navy forgets the recent attack too (owner 2026-12-04)
    a.receipt='Local warrant cleared.'+(services.hangar?' Hangar services restored.':'');a.lawNotice=goodNews(a.receipt);
    return;
  }
  if (order.action==='settlePsiFine') {
    const ctx=world&&psiContext(world);
    if(!ctx)return;
    const paid=settlePsiFine(a,{systemId:port.systemId,year:ctx.year,flags:ctx.flags});
    a.receipt=paid.ok?'Psi Corps fine of '+paid.fine+' cr paid. Docking at Earth-held ports is restored; your file stands.':paid.reason;
    return;
  }
  const shopHandled=shipShopOrder(pilot,order,services,port.systemId,world);
  if(shopHandled){
    if(a.activeRetrofit&&a.activeRetrofit.fitId!==pilot.loadoutId)
      a.activeRetrofit={...a.activeRetrofit,fitId:pilot.loadoutId,revision:a.activeRetrofit.revision+1};
    return;
  }
  if((port===listed||port.services.market)&&commodityOrder(pilot,order,world,port))return;
  if (!testPurchase && (a.localHeat?.[port.systemId] || 0)>=2 && ['purchaseHull','fitItem','refit','loadReserve'].includes(order.action)) {
    a.receipt='Local warrant: the hangar refused your exchange or refit.';return;
  }
  switch(order.action) {
    case 'loadReserve': {
      const quote=rearmQuote(pilot,services.hangar,order.quantity,order.mountId);
      if(!quote)break;
      const fit=resolvePilotLoadout(pilot);
      const gun=order.mountId===undefined?fit.secondary:fit.weaponGroups.secondary.find(w=>w.mountId===order.mountId);
      const held=a.ammoReserve?.[gun?.ammo]??0;
      if(!Number.isSafeInteger(held) || held<quote.quantity || order.ammoId!==gun.ammo)break;
      a.ammoReserve[gun.ammo]=held-quote.quantity;
      setMountMagazine(pilot,fit,gun,mountMagazine(pilot,fit,gun)+quote.quantity);
      a.receipt=quote.name+' · '+quote.quantity+' loaded from reserve.';return;
    }
    case 'recoverPrize': {
      if(services.market && collectPrizeCargo(a,pilot.cargoCapacity,order.commodityId))return;
      break;
    }
    case 'sellOre': {
      const price=oreSalePrice(port);
      if (!price || !(a.ore>0)) break;
      sellOreUnits(a,price);a.receipt='Ore sold for '+price+' credits.';return;
    }
    case 'repair': {
      const price=repairPrice(pilot,services.hangar?.repair);
      if(order.quoteTotal!==undefined && order.quoteTotal!==price){a.receipt='Repair quote changed. Review the current price.';return;}
      if (!price || a.credits<price || !needsRepair(pilot)) break;
      a.credits-=price;delete pilot.driveDamaged;pilot.hull=pilot.maxHull;delete pilot.hullScars;pilot.armor=pilot.maxArmor;pilot.shield=pilot.maxShield;
      if(pilot.damageLog)pilot.damageLog.length=0;
      a.receipt='Structure inspected, armor repaired and shield recharged.';return;
    }
    case 'rearm': {
      const quote=rearmQuote(pilot,services.hangar,order.quantity,order.mountId);
      if (!quote || a.credits<quote.price) break;
      a.credits-=quote.price;
      const fit=resolvePilotLoadout(pilot);
      const gun=order.mountId===undefined?fit.secondary:fit.weaponGroups.secondary.find(w=>w.mountId===order.mountId);
      setMountMagazine(pilot,fit,gun,mountMagazine(pilot,fit,gun)+quote.quantity);
      a.receipt=quote.name+' · '+quote.quantity+' loaded for '+quote.price+' cr.';
      return;
    }
    case 'buyBeacons': {
      const quote=beaconQuote(pilot,services.hangar,order.quantity);
      if(!quote || a.credits<quote.price)break;
      a.credits-=quote.price;
      (a.ammoReserve ??= {})[beaconAmmoId]=quote.reserve+quote.quantity;
      a.receipt=quote.name+' · '+quote.quantity+' loaded for '+quote.price+' cr.';
      return;
    }
    case 'fitItem':
    case 'storeItem':
      if(services.hangar && inventoryOrder(pilot,order))return;
      break;
    case 'purchaseHull': {
      const sale=shipSales.find(s=>s.hullId===order.hullId);
      const price=sale?exchangePrice(pilot,sale):Infinity;
      if (!services.hangar || !sale || !eligibleSale(pilot,sale) || sale.hullId===pilot.hullId || a.credits<price) break;
      const fit=describePilotFit(pilot,sale.loadoutId);
      if(!storageChangeAllowed(pilot,{...a,hardwareMounts:{},installedItemId:undefined},fit)){a.receipt='The new ship cannot carry your stored outfits. Free outfit mass first.';return;}
      const occupied=occupiedHold(a);
      if (occupied>fit.hull.cargoCrates) break;
      if(a.activeRetrofit?.itemId||Object.values(a.hardwareMounts??{}).some(binding=>isRetrofitMountId(binding.mount))){
        a.receipt='Return the retrofit weapon to inventory before exchanging this ship.';return;
      }
      const next=combatSystems(fit,pilot.account);
      // Carry condition and ammunition forward, so exchanging hulls cannot refill either.
      for (const [field,max] of [['shield','maxShield'],['armor','maxArmor'],['hull','maxHull']])
        next[field]=next[max]*(pilot[max]>0 ? Math.max(0,Math.min(1,pilot[field]/pilot[max])) : 0);
      next.ammo=carryAmmo(pilot,fit);
      next.mountAmmo=carryMountAmmo(pilot,fit);
      next.capacitor=clampCapacitor(pilot.capacitor,next.maxCapacitor);
      a.credits-=price;
      Object.assign(pilot,next);delete pilot.hullScars;delete a.hardwareMounts;delete a.activeRetrofit;delete a.installedItemId;
      a.activeShipId=(a.activeShipId??'ship-'+(pilot.legalId||pilot.id))+'-exchange-'+order.id;
      delete a.activeShipProvenance;
      a.activeShipGeneration=(a.activeShipGeneration??0)+1;
      a.receipt='Hull exchange complete. Existing cargo and account retained; repairs and ammunition billed separately.'; return;
    }
    case 'refit': {
      if(hasRetrofitLoadoutMarker(order.loadoutId)){
        a.receipt='Retrofit permission is attached to the shipyard record and cannot be selected in a fit order.';return;
      }
      if(factoryEquipmentIssued(pilot)){a.receipt='A factory weapon from this ship is in your locker. A whole-ship refit would issue it again, so refit is closed for this ship.';return;}
      // Test mode refits are free, like every other Test mode exchange; elsewhere a berth with no refit price offers none.
      const price=services.hangar?.testMode?0:services.hangar?.refit;
      const offered=services.hangar?.testMode===true||price>0;
      const requested=describePilotFit(pilot,order.loadoutId);
      // A Rare or Unique (graded or boosted outfit id) is fitted only from an owned item instance (fitItem), never named in a refit string; Test mode excepted.
      if(requested?.fit.some(m=>gradeIdOf(m.outfit)!==m.outfit)&&services.hangar?.testMode!==true)return void(a.receipt='Rare and Unique equipment is fitted from your stored items, not by a refit order.');
      if(a.activeRetrofit&&(!Object.keys(a.hardwareMounts??{}).length||a.activeRetrofit.itemId)){
        if(a.activeRetrofit.itemId)return void(a.receipt='Return the retrofit weapon to inventory before refitting this ship.');
        const owned=retrofitRecordPositions(a.activeRetrofit,a).map(p=>retrofitOptions(pilot.hullId).find(entry=>entry.id===p.optionId&&entry.mountId===p.mountId));
        if(owned.some(option=>!option)||!requested||requested.hullId!==pilot.hullId||requested.hangarOnly||order.loadoutId.includes('@'))break;
        order={...order,loadoutId:owned.reduce((id,option)=>addRetrofitLoadoutId(id,option.fitMarker,option.id,option.mountId),order.loadoutId)};
      } else if(a.activeRetrofit&&Object.keys(a.hardwareMounts??{}).length) return void(a.receipt='Return fitted hardware to inventory before refitting this ship.');
      if(offered && requested?.requiredEarned && !serviceFitEarned(a,requested.requiredEarned))return void(a.receipt=serviceFitRequirement(requested.requiredEarned));
      if (!offered || a.credits<price || !refitPilot(pilot,order.loadoutId)) break;
      delete a.hardwareMounts;
      if(a.activeRetrofit){a.activeRetrofit={...a.activeRetrofit,fitId:pilot.loadoutId,revision:a.activeRetrofit.revision+1};}
      a.credits-=price;a.receipt='Fit installed. Ammunition and repairs are billed separately.';return;
    }
  }
  a.receipt='Order declined. Check services, funds and available hold space.';
}

