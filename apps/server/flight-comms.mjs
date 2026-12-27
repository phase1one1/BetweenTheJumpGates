import {interactionRadius,withinSiteRange} from '../../packages/sim/flight.mjs';
import {locate} from '../../packages/sim/regional.mjs';
import {withLanePilot} from '../../packages/sim/hyperspace-lane-world.mjs';
import {trafficSnapshot} from '../../packages/sim/flight-traffic.mjs';
import {systemNames} from '../../packages/sim/galaxy-sortie.mjs';
import {portById} from '../../packages/sim/port-services.mjs';
import {dockClearanceHail} from '../../packages/sim/dock-clearance.mjs';
import {patrolOffer,requestPatrol,takePatrolNotice} from '../../packages/sim/patrol-dispatch.mjs';
import {negotiateWithdrawal} from '../../packages/sim/npc-parley.mjs';
import {distressHail,distressHit} from '../../packages/sim/distress-rescue.mjs';
import {hailVariantFor,vorlonEscalationHail} from '../../packages/sim/consequence-lean.mjs';
import {psiDealOrder,psiLiaisonHail} from '../../packages/sim/psi-pursuit.mjs';
import {contactById} from '../../packages/sim/consequences.mjs';
import {psiLiaisonContactId} from '../../packages/sim/psi-heat.mjs';
import {openOfferBy} from '../../packages/sim/mission-system.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createCommsLog} from '../../packages/sim/comms-log.mjs';
import {releaseHire} from '../../packages/sim/hired-crew.mjs';
import {missionPilotKey} from '../../packages/sim/mission-scenarios.mjs';

export function attachFlightComms(room,commit){
  const inbound=new WeakMap(), lastCall=new WeakMap();
  // Every received line also goes into the receiving pilot's comms log (last 40, in memory), except flight-control chatter
  // such as "Channel busy" and the player-trade channel, which are not transmissions from a contact.
  const commsLog=room.commsLog??=createCommsLog(),unlogged=new Set(['Flight communications','Trade channel']);
  const send=(client,message)=>{
    client.send('comms',message);
    if(typeof message?.line!=='string'||unlogged.has(message.name))return;
    const world=locate(room.region,client.sessionId),pilot=world?.pilots.get(client.sessionId);
    if(pilot)commsLog.record(missionPilotKey(pilot),{systemId:world.systemId,speaker:message.name,text:message.line,kind:'parley'});
  };
  const tell=(client,name,line)=>send(client,{name,line});
  // The next flight snapshot recovers a missed arrival notification after a
  // tab resumes. Only the intended receiver in the same system can see it.
  function incoming(client,world){
    const result=takePatrolNotice(world.pilots.get(client.sessionId));
    if(result)send(client,result);
    const waiting=inbound.get(client);
    if(!waiting)return null;
    const sender=world.pilots.get(waiting.id),receiver=world.pilots.get(client.sessionId);
    if(world.systemId!==waiting.system||waiting.until<=Date.now()||!sender||sender.docked||sender.jump||!receiver||receiver.docked||receiver.jump){
      inbound.delete(client);return null;
    }
    return {id:sender.id,name:sender.name,until:waiting.until};
  }
  room.onMessage('hail',(client,order)=>{
    const home=locate(room.region,client.sessionId),homePilot=home?.pilots.get(client.sessionId);
    if(!homePilot||typeof order?.id!=='string'||order.id.length>128)return;
    if(order.kind==='hire'){
      const account=homePilot.account,hires=account?.hires;
      if(!hires?.length)return;
      if(order.id==='wing'){
        if(homePilot.docked||homePilot.jump||!['hold','engage'].includes(order.action))return;
        const hold=order.action==='hold';
        if(hold===!!homePilot.hireHold)return;
        homePilot.hireHold=hold;
        return tell(client,'Wing operations',hold?'Holding position. We’ll regroup for the jump.':'Engaging hostiles.');
      }
      const hire=hires.find(row=>row.id===order.id);
      if(!hire||!['release','renew'].includes(order.action)||!!hire.release===(order.action==='release'))return;
      const previous=account.receipt;
      releaseHire(homePilot,hire.id);
      try{commit?.();}catch{
        hire.release=!hire.release;
        account.receipt=previous;
        return tell(client,hire.name,'Could not save your order. Duty unchanged.');
      }
      return tell(client,hire.name,account.receipt);
    }
    // A pilot flown on a hyperspace lane hails the ships of the instance's lane world, as in normal space.
    withLanePilot(room.region,home,homePilot,(world,pilot)=>{
    if(order.action==='tradeRequest'){
      const response=room.exchange.hail(client.sessionId,order.kind,order.id);
      return tell(client,'Trade channel',response.line);
    }
    if(pilot.docked||pilot.jump)return;
    const now=Date.now(),id=order.id;
    const gone=()=>tell(client,'Flight communications','Contact unavailable on this frequency.');
    if(order.action==='patrol'){
      const reply=requestPatrol(world,pilot,order);
      if(reply)send(client,reply);
      return;
    }
    const localReply=(name,line)=>send(client,{name,line,patrol:patrolOffer(world,pilot,order)});
    // An immediate reply to a quote is allowed during the ordinary hail cooldown.
    // The sim checks the live quote and decides the price and odds on the server.
    if(order.action==='dock-bribe'){
      if(order.kind!=='port'||!Number.isInteger(order.tier)||order.tier<1||order.tier>3||
        !Number.isSafeInteger(order.token)||order.token<1)return;
      const reply=dockClearanceHail(world,pilot,order,commit);
      return reply?send(client,reply):gone();
    }
    // P6: Psi Corps deals (compliance, fine, private payment, favour) from a Psi Cop, a pursuit wing or the port liaison.
    if(order.action==='psi-deal'){
      const terms=psiDealOrder(world,pilot,order,commit);
      if(terms)send(client,terms);
      return;
    }
    if(order.action==='pay-withdrawal'||order.action==='surrender-transfer'){
      const attacker=world.raiders?.find(ship=>ship.frontierRole==='raider' && ship.id===id && !ship.withdrawal);
      const terms=negotiateWithdrawal(world,pilot,order,now,commit);
      if(attacker?.withdrawal)distressHit(world,pilot,attacker);
      if(terms)send(client,terms);
      return;
    }
    const distress=distressHail(world,pilot,order,commit);
    if(distress)return send(client,distress);
    if(order.kind==='reply'){
      const waiting=incoming(client,world);
      const caller=room.clients.find(peer=>peer.sessionId===id);
      if(!waiting||waiting.id!==id||!caller)return gone();
      inbound.delete(client);
      tell(caller,pilot.name,'Hail acknowledged. We read you.');
      return tell(client,world.pilots.get(id).name,'Acknowledgement transmitted.');
    }
    if(now-(lastCall.get(client)??0)<650)return tell(client,'Flight communications','Channel busy. Try again in a moment.');
    lastCall.set(client,now);
    const terms=negotiateWithdrawal(world,pilot,order,now);
    if(terms)return send(client,terms);
    if(order.kind==='port'&&id.startsWith('psi:')){
      const offer=openOfferBy(room.region,pilot,missionDefinitions,contactById(psiLiaisonContactId)?.name);
      const liaison=psiLiaisonHail(world,pilot,id.slice(4),portById.get(offer?.portId)?.name);
      return liaison?send(client,liaison):gone();
    }
    if(order.kind==='port'){
      const site=world.sites.find(site=>site.kind==='port'&&site.id===id);
      if(!site)return gone();
      const clearance=dockClearanceHail(world,pilot,order,commit);
      if(clearance)return send(client,clearance);
      const port=world.privatePort?.id===id?world.privatePort:portById.get(id);
      const controller=port?.kind==='planet'?'Surface control':'Dock control';
      const range=interactionRadius(site);
      const instruction=world.dockingClosed?'Berths are closed. Hold position outside the approach lane.':
        withinSiteRange(pilot,site)?'You are inside the approach zone. Brake to 50 m/s or slower, then request docking with X.':
        'Approach within '+Math.round(range)+' m of the '+(site.surface?'landing site':'station center')+' and slow to 50 m/s or less before requesting docking.';
      return localReply(site.name,controller+' to '+pilot.name+'. '+instruction);
    }
    if(order.kind==='pilots'){
      const peer=room.clients.find(peer=>peer.sessionId===id),target=world.pilots.get(id);
      if(!peer||!target||target===pilot||target.docked||target.jump)return gone();
      inbound.set(peer,{id:client.sessionId,system:world.systemId,until:now+60000});

      return tell(client,target.name,'Hail transmitted. Awaiting the pilot’s reply.');
    }
    if(order.kind==='traffic'){
      const ship=trafficSnapshot(world).find(row=>row.id===id);
      if(!ship)return gone();
      if(ship.kind==='dark-contact')return tell(client,ship.name,'Carrier tone, nothing else. The return sits at the edge of your scan and says nothing.');
      if(ship.faction==='shadow')return tell(client,ship.name,'Carrier noise. No reply on the civilian channel.');
      // Faction consequences P4: routine traffic may answer in a lean variant (silence, guarded, scripted politeness) or relay a
      // Vorlon warning in 2261. Lines only: nothing becomes hostile and nothing is destroyed. Combat and distress replies keep priority.
      const routine=!ship.disabled&&ship.status!=='Escaping to the jumpgate'&&ship.aggressor!==pilot.id&&!ship.status?.startsWith('Engaging ');
      const graph=room.region.missionGraph,leanLine=routine&&graph&&(vorlonEscalationHail(graph,world.systemId,ship.id)??hailVariantFor(graph,world.systemId,ship.id));
      if(leanLine)return localReply(ship.captain && ship.captain!=='Unknown'?'Captain '+ship.captain+' aboard '+ship.name:ship.name,leanLine.line);
      const course=systemNames[ship.destinationSystemId];
      const response=ship.disabled?'Drives are down. Keep off our hull, will you?':
        ship.status==='Escaping to the jumpgate'?'We’re hit and we’re running for the gate. Get out of our way!':
        ship.aggressor===pilot.id?'Stop shooting at us! This channel is logged.':
        ship.status?.startsWith('Engaging ')?ship.status+'. Get out of our line of fire.':
        ship.motivation && ship.flightPlan?'We’re here to '+ship.motivation[0].toLowerCase()+ship.motivation.slice(1)+'. '+(course?'Next stop is '+course:ship.flightPlan)+'.':
        ship.freight?'Hauling '+ship.freight+(course?' to '+course:'')+'. Port control has the manifest if you want it.':
        course ? 'Bound for '+course+'. '+(ship.status?.includes(course)?'Read you fine, captain.':ship.status || 'Holding course.') :
        (ship.status || 'Traffic control has our transponder')+'.';
      return localReply(ship.captain && ship.captain!=='Unknown'?'Captain '+ship.captain+' aboard '+ship.name:ship.name,response);
    }
    if(order.kind==='targets'){
      const ship=world.targets.find(target=>target.id===id&&target.hp>0);
      if(!ship)return gone();
      return tell(client,ship.name,ship.boardable?(ship.disabled?'Emergency transponder only. Main drive offline.':'Get off this channel, captain. We’re holding course.'):
        ship.escortRaider?'No answer on the civilian channel.':'Automated training transponder. No crew aboard.');
    }
    gone();
    });
  });
  return incoming;
}
