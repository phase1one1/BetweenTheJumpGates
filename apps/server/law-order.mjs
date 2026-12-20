// The room's `lawOrder` message: loot, boarding, hatch scan and every other space-law order. One function so the host and the
// hyperspace boarding test send orders through the same dispatcher.
import {lootOrder} from '../../packages/sim/boarding-loot.mjs';
import {legalOrder} from '../../packages/sim/space-law.mjs';
import {boardPirate,hijackOptions,scanHatch} from '../../packages/sim/boarding.mjs';
import {prizeLawAction,prizeOfferView,prizeOrder} from '../../packages/sim/prize-command.mjs';
import {convoyHijackContext,settleConvoyHijack} from '../../packages/sim/mission-system.mjs';
import {portById} from '../../packages/sim/port-services.mjs';

export const prizeLawContext=Object.freeze({ports:portById,convoy:convoyHijackContext,settleConvoy:settleConvoyHijack});

export function projectPrizeLaw(state,world,pilot,context=prizeLawContext){
  if(context.replay)return;
  const options=hijackOptions(world,pilot,state,context);
  if(options)state.hijackOptions=options;
  const offer=prizeOfferView(world,pilot);
  if(offer)state.prizeOffer=offer;
}

export function dispatchLawOrder(world,pilot,order,{commit,collect,prizes=prizeLawContext}={}) {
  if(!pilot)return;
  if(prizes.replay&&prizeLawAction(order?.action))return;
  if(['takeLoot','jettison'].includes(order?.action)){lootOrder(world,pilot,order,commit);collect?.(pilot);}
  else if(['plunder','hijack'].includes(order?.action))boardPirate(world,pilot,order,undefined,prizes);
  else if(['prizeCommand','prizePark'].includes(order?.action))prizeOrder(world,pilot,order,commit);
  else if(order?.action==='scanHatch')scanHatch(world,pilot,order,commit);
  else legalOrder(world,pilot,order);
}
