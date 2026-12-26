import commodities from '../../content/systems/commodities.json' with {type:'json'};
import {activeIncidentRelief,receiveIncidentRelief} from './incident-relief.mjs';
import {applyTransfer,commodityAboard} from './market-cargo.mjs';
import {commodityRows} from './market-quotes.mjs';
import {portById} from './port-services.mjs';
import {missionPilotKey,missionPilots} from './mission-scenarios.mjs';

export const supplyName=id=>id==='ore'?'bulk ore':commodities.goods[id]?.name??id;
// The order in the market's own words, and how much of it one pilot has aboard.
export const supplyTask=item=>'Bring '+item.quantity+' '+supplyName(item.commodityId)+' to '+(portById.get(item.portId)?.name??'the named berth');
export function supplyProgress(run,account,item){
  const name=supplyName(item.commodityId),source=run.definitionSnapshot?.contract?.reliefIncidentId?' from another system':'';
  return name[0].toUpperCase()+name.slice(1)+source+' aboard: '+Math.min(supplyAmount(run,account,item),item.quantity)+' / '+item.quantity;
}

export function supplyAmount(run,account,item){
  const id=item.commodityId,count=id==='ore'?account.ore:commodityAboard(account,id);
  if(!Number.isSafeInteger(count)||count<0)return 0;
  if(!run.definitionSnapshot?.contract?.reliefIncidentId)return count;
  const origin=account.marketOrigin?.[id],source=portById.get(origin?.portId);
  return origin?.quantity===count&&source?.services.market&&source.systemId!==item.systemId?count:0;
}

function matchingRelief(graph,contract,item){
  const active=activeIncidentRelief(graph,item.systemId,item.commodityId);
  if(active?.incident.id===contract.reliefIncidentId)return active;
}

export function supplyOfferBlock(graph,definition){
  if(!definition.contract?.reliefIncidentId)return '';
  const item=definition.nodes.supply.objective;
  const relief=matchingRelief(graph,definition.contract,item);
  return relief?.relief.remaining>=item.quantity?'':'The emergency order has changed. Review the current postings.';
}

// Prefer the pilot who took the job, then teammates in join order. Each
// delivery comes from one hold physically present at the receiving berth.
export function supplyCarrier(region,run,item){
  const world=region.get(item.systemId);
  return [...missionPilots(region,run)].sort((a,b)=>(missionPilotKey(b)===run.actor)-(missionPilotKey(a)===run.actor))
    .find(p=>!p.jump&&!p.disabled&&!p.trainingRecoverySeconds&&p.docked&&p.portId===item.portId&&
      world?.pilots.get(p.id)===p&&supplyAmount(run,p.account,item)>=item.quantity);
}

export function consumeSupply(region,run,item){
  const pilot=supplyCarrier(region,run,item);
  if(!pilot)throw Error('One pilot must dock with all of the goods in their own hold.');
  const {commodityId:id,portId,quantity}=item,account=pilot.account;
  if(id==='ore')account.ore-=quantity;
  else applyTransfer({owner:account,line:{row:{id}},count:quantity},false,portId);
  const contract=run.definitionSnapshot?.contract;
  if(!contract?.reliefIncidentId||region.trainingReplay)return;

  // A contract locks its purchase price even if other pilots fill the
  // shortage first. Only the incident named at acceptance can receive credit.
  const world=region.get(item.systemId),stock=world.marketStock?.[portId];
  const row=commodityRows(portId,stock).find(row=>row.id===id);
  if(row&&row.stock<2*row.initialStock){
    world.marketStock={...world.marketStock,[portId]:{...stock,[id]:Math.min(row.stock+quantity,2*row.initialStock)}};
  }
  const graph=region.missionGraph,relief=matchingRelief(graph,contract,item);
  const result=relief&&receiveIncidentRelief(graph,world,relief,quantity,pilot.name);
  if(result)run.effectText=result.delivered+' units delivered toward the shortage. '+result.remaining+' still needed.';
}
