import {standingOf} from './faction-standing.mjs';
import {resolveSystemAuthority} from './system-authority.mjs';
import {worldGraph} from './consequences.mjs';
import {navalDealerEra} from './naval-commissions.mjs';

// Civilian berths are supplied by the dock union, independently of the system navy.
export function commercialContext(account,portId,systemId,world){
  const graph=worldGraph(world);
  const authority=resolveSystemAuthority(systemId,{year:graph?.year??world?.campaignYear,flags:graph?.flags,belligerents:graph?undefined:world?.belligerents}).authorityFaction;
  const faction=['station','harbor','spur'].includes(portId)?'civilian':
    ['earth','narn','centauri','minbari','drazi','ranger','civilian'].includes(authority)?authority:'civilian';
  const points=standingOf(account,faction);
  const day=Math.floor(Math.max(0,graph?.clock??0)/3600);
  const navalEra=navalDealerEra(portId,graph??{year:world?.campaignYear,flags:world?.encounterFlags});
  return {faction,points,day,sponsored:points>=90 && account?.hireSponsorshipDay!==day,...(navalEra&&{navalEra})};
}
