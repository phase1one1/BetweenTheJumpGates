import {trafficContacts} from './flight-traffic.mjs';
import {raiderProbability} from './raider-encounters.mjs';
import {prizeChampions} from './prize-champions.mjs';
import {warrantFine} from './port-services.mjs';
import {psiShipHail} from './psi-pursuit.mjs';
import {simNow} from './sim-random.mjs';
import {huntEscapes} from './standing-hunters.mjs';
import {cancelEncounterTransit,pickupRange} from './encounter-transit.mjs';

const quotes=new WeakMap();

export function negotiateWithdrawal(world,pilot,order,now=simNow(world),commit) {
  if(!world || !pilot || world.pilots.get(pilot.id)!==pilot)return;
  if (!['traffic','targets'].includes(order?.kind)) return;
  const surrender=order.action==='surrender-transfer';
  const pay=order.action==='pay-withdrawal'||surrender;
  const ship=order.kind==='targets' ? world.targets.find(c=>c.id===order.id) : trafficContacts(world).find(c=>c.id===order.id);
  const reply=line=>({name:ship?.name ?? 'Flight communications',line});
  if (!ship || pilot.docked || pilot.jump || pilot.disabled || pilot.trainingRecoverySeconds ||
      ship.destroyed || ship.disabled || ship.hull<=0 || ship.hp===0)
    return pay?reply('The ship is unavailable. No credits transferred.'):undefined;
  if (ship.withdrawal) return reply('We’re already burning for the gate. Stay off our line and we’ll be gone.');
  // P6: Psi Corps ships answer with their own terms (compliance deals, a fine, or nothing at tier 4). Never a warrant buy-off.
  if(ship.psiCorps){
    if(pay)return reply('Please. This channel does not take payment. Use the terms you were offered.');
    return psiShipHail(world,pilot,ship);
  }
  const bounty=!!ship.bountyContract;
  if(bounty && ship.inTransit)return reply('Gate interference. Call back once we’re clear of the aperture.');
  if(bounty && ship.bountyTargetKey!==(pilot.legalId || pilot.id))return reply('Your face isn’t on our warrant. Keep your money. No credits transferred.');
  const lot=pilot.account.encounterTransit;
  if(ship.transitEventId && (lot?.eventId!==ship.transitEventId||lot.generation!==(pilot.account.shipGeneration??0)))return reply('The transfer is closed.');
  if(surrender&&(!ship.transitEventId||order.eventId!==ship.transitEventId))return reply('No outstanding transfer request.');
  if(bounty && !ship.transitEventId && !ship.standingHunterFaction && !warrantFine(pilot.account,world.systemId))return reply('Dispatch just pulled the warrant. Nobody’s paying for you now. No credits transferred.');
  if(ship.standingHunterFaction && !(ship.bountyPrice>0))return reply((pay?'No credits transferred. ':'')+'There’s no price. '+huntEscapes);
  const raider=bounty || ship.escortRaider || ship.kind==='raider';
  if (!raider) {
    if (ship.championKey) return reply(prizeChampions[ship.championKey].captain+' here. Put your credits away. You can’t buy off a reputation like mine.');
    if (ship.aggressor===pilot.id && ['patrol','escort'].includes(ship.kind))
      return reply('Negative. We’re under orders to cover this flight. Break contact or be engaged. No stand-down for sale.');
    return pay?reply('Nothing to buy here, pilot. No credits transferred.'):undefined;
  }
  if (ship.escortRaider) return reply('Off the channel. You’re not the job.');
  if (!ship.escortRaider && !world.pilots.has(ship.aggressor)) return reply('Not after your wing. Move along.');
  if (!pay) {
    const price=bounty?ship.bountyPrice:ship.escortRaider?55:35+5*Math.round(raiderProbability(pilot.account)*15);
    quotes.set(pilot,{ship,kind:order.kind,systemId:world.systemId,price,until:now+30000});
    if(ship.transitEventId)return {...reply('Close within '+pickupRange+' m to hand over the '+(lot.kind==='passenger'?'passengers':'shipment')+' and forfeit delivery, or pay us over this channel to leave. You can also outrun us.'),
      withdrawalOffer:{kind:order.kind,id:ship.id,systemId:world.systemId,price,eventId:lot.eventId}};
    const line=ship.standingHunterFaction?'Pay '+price+' cr and we all turn back. Your standing stays as it is. '+huntEscapes:bounty?'Pay '+price+' cr and the whole flight peels off you. The warrant stays on file here, mind.':
      price+' cr and I stop shooting and head for the gate. Just my ship. The rest make their own deals.';
    return {...reply(line),
      withdrawalOffer:{kind:order.kind,id:ship.id,systemId:world.systemId,price}};
  }
  const quote=quotes.get(pilot);
  if (!quote || quote.ship!==ship || quote.kind!==order.kind || quote.systemId!==world.systemId ||
      order.systemId!==world.systemId || quote.price!==order.price || quote.until<=now)
    return reply('That price is dead. Hail again for a fresh quote. No credits transferred.');
  if(surrender){
    const distance=Math.hypot(pilot.x-ship.x,pilot.y-ship.y,pilot.z-ship.z);
    if(!Number.isFinite(distance)||distance>pickupRange)return {...reply('Close within '+pickupRange+' m to hand over the transfer. Your manifest is unchanged.'),
      withdrawalOffer:{kind:quote.kind,id:ship.id,systemId:quote.systemId,price:quote.price,eventId:lot.eventId}};
    const prior={withdrawal:ship.withdrawal,gateOffset:ship.gateOffset,aggressor:ship.aggressor,alertSeconds:ship.alertSeconds,npcTarget:ship.npcTarget,status:ship.status};
    Object.assign(ship,{withdrawal:'approach',gateOffset:0,aggressor:null,alertSeconds:0,npcTarget:null,status:'Transfer complete · departing'});
    try{
      const line=cancelEncounterTransit(pilot,commit,lot.title+' handed over to '+ship.name+'. No delivery fee.');
      quotes.delete(pilot);
      return reply(line);
    }catch{
      Object.assign(ship,prior);
      return reply('Transfer failed. Your manifest is unchanged.');
    }
  }
  if (!Number.isFinite(pilot.account.credits) || pilot.account.credits<quote.price)
    return {...reply('Transfer declined. It’s '+quote.price+' cr, and you haven’t got it. No credits transferred.'+(ship.standingHunterFaction?' '+huntEscapes:'')),
      withdrawalOffer:{kind:quote.kind,id:ship.id,systemId:quote.systemId,price:quote.price}};
  const fields={withdrawal:'approach',gateOffset:ship.id.endsWith('0')?-25:25,aggressor:null,
    alertSeconds:0,npcTarget:null,status:'Paid to withdraw · bound for the jumpgate'};
  const departing=bounty?world.raiders.filter(s=>s.bountyContract===ship.bountyContract && !s.destroyed && !s.disabled && !s.withdrawal):[ship];
  const prior=departing.map(member=>Object.fromEntries(Object.keys(fields).map(field=>[field,member[field]])));
  const balance=pilot.account.credits,receipt=pilot.account.receipt,travelSeconds=pilot.raiderTravelSeconds;
  pilot.account.credits-=quote.price;
  pilot.raiderTravelSeconds=0;
  for(const member of departing)Object.assign(member,fields);
  pilot.account.receipt='Paid '+quote.price+' cr to '+ship.name+' for withdrawal.';
  try {commit?.();}
  catch {
    departing.forEach((member,index)=>Object.assign(member,prior[index]));
    pilot.account.credits=balance;
    pilot.account.receipt=receipt;
    pilot.raiderTravelSeconds=travelSeconds;
    return reply('The payment could not be recorded. No credits transferred. Hail again to retry.');
  }
  quotes.delete(pilot);
  return reply(quote.price+' cr received. Pleasure. Guns cold, we’re gone.');
}
