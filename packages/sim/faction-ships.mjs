import {describeLoadout,outfitStock,replacementFit,shipSales} from './flight-content.mjs';
import {suppliers} from './faction-benefits.mjs';
import {thresholds} from './faction-standing.mjs';
import {bindHardware,retailInstance} from './hardware-inventory.mjs';

// These are dealer packages on existing hulls. Only ordinary loadout ids and
// bound hardware go home with the pilot, so later standing changes affect sales only.
export const kitDiscountPercent=20;
const kitPrice=part=>Math.round(part.price*(100-kitDiscountPercent)/100);
function packageSale(variantId,name,hullId,port,faction,minStanding,...outfits){
  const base=shipSales.find(s=>s.hullId===hullId);
  if(!base || base.ports&&!base.ports.includes(port))throw new Error('Invalid dealer for '+name);
  const components=outfits.map(id=>outfitStock.find(o=>o.id===id));
  let fit=describeLoadout(base.loadoutId),gearPrice=0;
  for(const item of components){
    if(!item || item.permit || item.tier==='Unique' || item.rarity==='Unique')throw new Error('Invalid dealer equipment for '+name);
    fit=replacementFit(fit,item.id);
    if(!fit)throw new Error('Cannot fit '+item.name+' on '+name);
    gearPrice+=kitPrice(item);
  }
  return {...base,variantId,name,ports:[port],faction,factionName:suppliers[faction].name,minStanding,
    price:base.price+gearPrice,gearPrice,components,stockFitId:base.loadoutId,loadoutId:fit.id};
}

export const factionShips=Object.freeze([
  packageSale('earth-interceptor','Starfury Interceptor','aurora','sol-port','earth',thresholds.trusted,'defenseLaser','courierDrive'),
  packageSale('narn-siege','Frazi Siege','frazi','narn-port','narn',thresholds.trusted,'regimePlating','heavyLauncher'),
  packageSale('centauri-courier','Sentri Courier','sentri','centauri_prime-port','centauri',thresholds.trusted,'houseDrive','houseReactor'),
  packageSale('drazi-vanguard','Sky Serpent Vanguard','sky_serpent','zhabar-port','drazi',thresholds.trusted,'gimbalJets','regimePlating'),
  packageSale('minbari-guard','Nial Guard','nial','minbar-port','minbari',thresholds.ally,'latticeShield','courierDrive'),
  packageSale('ranger-scout','Ranger Nial Scout','nial','minbar-port','ranger',thresholds.ally,'listeningArray','latticeShield'),
  packageSale('civilian-trader','Caravan Trader','caravan','harbor','civilian',thresholds.trusted,'pivotJets','gateScanner')
]);

export function variantHardware(pilot,sale,orderId){
  const lot={account:{}},base=describeLoadout(sale.stockFitId),fit=describeLoadout(sale.loadoutId);
  const items=sale.components.map((part,index)=>{
    const item=retailInstance(part,'yard-fit-'+(pilot.legalId||pilot.id)+'-'+orderId+'-'+index);
    if(!bindHardware(lot,base,fit,item))throw new Error('Cannot bind '+part.name+' on '+sale.name);
    return {...item,purchasePriceCr:kitPrice(part),acquisition:sale.name};
  });
  return {items,mounts:lot.account.hardwareMounts};
}
