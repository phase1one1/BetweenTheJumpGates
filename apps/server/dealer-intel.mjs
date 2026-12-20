import {visiblePortIntel} from '../../packages/sim/port-intel.mjs';
import {portById} from '../../packages/sim/port-services.mjs';
import {dealerLots,stocked} from '../../packages/sim/ship-shop.mjs';
import {dealerSummary} from '../../packages/sim/faction-dealer.mjs';
import {factionShips} from '../../packages/sim/faction-ships.mjs';
import {eligibleSale,exchangePrice} from '../../packages/sim/faction-duty.mjs';
import {effectiveMissionStock} from '../../packages/sim/war-economy.mjs';
import {simNow} from '../../packages/sim/sim-random.mjs';

const last=new WeakMap();
// This is a public dealer bulletin for known berths, separate from saved market observations.
// Only transmit changes. A remote sale can take up to ten seconds to reach another pilot.
export function projectDealerIntel(region,seat,pilot,state,now=simNow(region)) {
  const prior=last.get(seat),day=Math.floor(now/86400000);
  if(!state.portIntel && prior?.account===pilot.account && prior.day===day && now<prior.next)return;
  const reports={};
  for(const {portId,systemId} of state.portIntel ?? visiblePortIntel(region,pilot.account)) {
    const port=portById.get(portId),world=region.get(systemId);
    if(!port || port.systemId!==systemId || !world || world.privatePort || world.dockingClosed ||
      world.tradeRestricted || (pilot.account.localHeat?.[systemId]??0)>=2)continue;
    if(!port.services.hangar)continue;
    const hangar={...port.services.hangar,missionStock:effectiveMissionStock(world)};
    const visitor={portId,account:pilot.account,hullId:pilot.hullId};
    const {chance,slots,requisition}=dealerSummary(pilot,port);
    const lots=[],choices=[];
    for(const lot of dealerLots(world,port,pilot,now)){
      if(lot.required===90)choices.push([lot.label,lot.price,lot.factionName]);
      else lots.push([lot.label,lot.price]);
    }
    const ships=factionShips.filter(s=>s.ports.includes(portId) && stocked(hangar,'shipyard',s.hullId) &&
      eligibleSale(visitor,s,hangar)).map(s=>[s.name,exchangePrice(visitor,s)]);
    if(lots.length || ships.length || (chance && stocked(hangar,'outfitter')))
      reports[portId]={lots,ships,chance:stocked(hangar,'outfitter')?Math.round(chance*100):0,slots,
        ...(requisition&&stocked(hangar,'outfitter')&&{choices})};
  }
  const signature=JSON.stringify(reports);
  if(state.portIntel || signature!==prior?.signature)state.dealerReports=reports;
  last.set(seat,{signature,account:pilot.account,next:now+10000,day});
}
