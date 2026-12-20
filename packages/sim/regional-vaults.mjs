import {eligibleSale} from './faction-duty.mjs';
import {shipSales} from './flight-content.mjs';
import {shippingContainers} from './loot-sources.mjs';
import {technomageId,technomagePort} from './technomage-ship.mjs';
import {vorlonFighterId,vorlonYard} from './vorlon-ships.mjs';
import {rangerCommissionPort,rangerQualified} from './white-star.mjs';

const {price,odds}=shippingContainers.find(container=>container.id==='vault');
const canBuyHull=(pilot,hullId)=>{
  const sale=shipSales.find(sale=>sale.hullId===hullId);
  return !!sale&&eligibleSale(pilot,sale);
};

// These bases have no existing random Unique source. A regional lot uses the
// public Vault's Rare and Unique pools and reserves its Elite result for this list.
export const regionalVaults=Object.freeze([
  {id:'vault-survey-freight',name:'Survey and freight vault',portId:'harbor',
    eliteBaseIds:['navBeaconLauncher','massExpansionS','massExpansionM','massExpansionL']},
  {id:'vault-ranger',name:'Ranger vault',portId:rangerCommissionPort,eligible:pilot=>rangerQualified(pilot.account),
    eliteBaseIds:['rangerNeutronHead','rangerFusionHead','rangerScreen']},
  {id:'vault-nial',name:'Nial vault',portId:'minbar-port',eligible:pilot=>canBuyHull(pilot,'nial'),
    eliteBaseIds:['nialFusion']},
  {id:'vault-interface',name:'Flight interface vault',portId:'minbar-port',eligible:pilot=>canBuyHull(pilot,'flyer')||canBuyHull(pilot,'nial'),
    eliteBaseIds:['humanBridge']},
  {id:'vault-vorlon',name:'Vorlon vault',portId:vorlonYard,eligible:pilot=>canBuyHull(pilot,vorlonFighterId),
    eliteBaseIds:['vorlonLanceHead','vorlonSparkHead','vorlonSheath']},
  {id:'vault-technomage',name:'Techno-mage vault',portId:technomagePort,eligible:pilot=>canBuyHull(pilot,technomageId),
    eliteBaseIds:['mage_mirage','mage_veil','mage_probe','mage_repair']},
].map(lot=>Object.freeze({...lot,price,odds,artTier:'vault',eliteBaseIds:Object.freeze(lot.eliteBaseIds)})));

export function availableRegionalVaults(pilot){
  if(!pilot?.docked)return [];
  return regionalVaults.filter(lot=>lot.portId===pilot.portId && (!lot.eligible || lot.eligible(pilot)));
}
