import {rescueOffers} from './rescue-choices.mjs';
import {absentParticipants,recordEncounterLoss,recordRescue} from './encounter-outcomes.mjs';
import {settleStanding} from './mission-standing-effects.mjs';
import {standingNotices} from './faction-benefits.mjs';
import {worldRegions} from './world-region.mjs';
import {rescueOpening,rescueThanks} from './encounter-radio.mjs';
import {displacedPassengerLoss,passengerPodHail,passengerPodView} from './passenger-pods.mjs';
import {civilianIncident} from './civilian-incidents.mjs';
import {civilianEscortEligible,civilianEscortView} from './civilian-escort.mjs';
import {rescueStanding} from './encounter-memory.mjs';
import {transitOffer} from './encounter-transit.mjs';
import {holdCall} from './story-quiet.mjs';

const advance=20;
const claimWindow=90;
const assistRange=350;
const escortRange=600;
const rescueTimeout=240;
const trackedTimeout=330;
const seatKey=pilot=>pilot.legalId??pilot.id;
const flying=pilot=>pilot && !pilot.docked && !pilot.disabled && !pilot.jump && !pilot.trainingRecoverySeconds;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const findShip=(world,id)=>world.raiders?.find(ship=>ship.id===id)??world.traffic?.find(ship=>ship.id===id);
const alive=ship=>ship && !ship.destroyed && ship.hull>0;
const active=ship=>alive(ship) && !ship.disabled && !ship.withdrawal;

const escortOrder=attackers=>attackers?'Escort us to the rendezvous. Hit our pursuers and hail us when we arrive.':
  'Pursuit clear. Stay with us and hail when we reach the rendezvous.';

function member(rescue,pilot,create=false){
  const key=seatKey(pilot);
  let row=rescue.crew.find(m=>m.key===key);
  if(!row && create){row={key};rescue.crew.push(row);}
  return row;
}

export function civilianEscortCovered(world,event,ship,dt=0){
  const participants=[...world.pilots.values()].filter(pilot=>flying(pilot)&&distance(pilot,ship)<=escortRange);
  let covered=false;
  for(const pilot of participants){
    const row=member(event.rescue,pilot);
    if(row?.answered&&!row.barred){
      row.engaged=true;
      if(event.escort){
        row.coveredSeconds=(row.coveredSeconds??0)+dt;
        row.coverAt=event.escort.elapsed;
      }
      covered=true;
    }
  }
  return covered;
}

function radioLog(pilot,event,line){
  pilot.account.rescueReport={eventId:event.id,ship:event.rescue.shipName,line};
}

function recommend(pilot,event,row){
  if(!row?.eligible || row.commended || row.barred)return;
  row.commended=true;
  pilot.account.freightRescues=(pilot.account.freightRescues??0)+1;
  radioLog(pilot,event,'Freight Guild commendation received. Hail the captain for your '+row.share+' cr rescue payment.');
}

function payCivilianEscort(world,event){
  const {rescue,escort:job}=event,region=worldRegions.get(world);
  const crew=rescue.crew.filter(row=>row.eligible&&!row.paid&&!row.barred);
  if(!crew.length)return;
  const pilots=new Map();
  for(const local of region?.values()??[world]){
    for(const pilot of local.pilots.values())pilots.set(seatKey(pilot),pilot);
  }
  const resolution=job.kind==='clinic'?job.receiverName+' confirmed the patient transfer':
    job.receiverName+' confirmed departure with the '+(job.medical?'transport':'courier');
  for(const row of crew){
    try{
      const pilot=pilots.get(row.key)??absentParticipants.get(region)?.(row.key);
      if(!pilot?.account||!Number.isFinite(pilot.account.credits))continue;
      const {account}=pilot,standing={missionStanding:{...account.missionStanding}};
      const changes=settleStanding(standing,{},[{faction:job.faction,amount:3}]);
      const earned=changes[0]?.amount??0;
      const line=resolution+'. Paid your '+row.share+' cr share. '+rescueStanding(job.faction,earned)+'.';
      const firstClaim=!rescue.crew.some(member=>member.paid);
      account.credits+=row.share;
      account.missionStanding=standing.missionStanding;
      account.freightRescues=(account.freightRescues??0)+1;
      radioLog(pilot,event,line);
      // The fee and receipt are complete even if optional encounter news
      // fails. Mark it paid before creating the bulletin.
      row.paid=true;
      recordRescue(world,pilot,event,{credits:row.share,faction:job.faction,amount:earned,resolution,firstClaim});
    }catch(error){
      if(typeof region?.onError==='function'){
        try{region.onError(error,{systemId:world.systemId});}catch{}
      }else console.warn('Civilian escort settlement',event.id,error.message);
    }
  }
}

export function stepDistress(world,event,dt){
  const ship=findShip(world,event.freighterId);
  const rescue=event.rescue??={stage:'under-fire',shipName:ship?.name??'Freighter',captain:ship?.flightCrew?.captain??ship?.captain,
    budget:70+25*event.attackerIds.length,crew:[]};
  const job=event.escort;
  if(rescue.stage==='under-fire'&&job?.failed){
    rescue.stage='relieved';rescue.window=14;
    for(const pilot of world.pilots.values())if(member(rescue,pilot))radioLog(pilot,event,job.failed);
  }else if(['under-fire','safe'].includes(rescue.stage) && !alive(ship)&&!job?.shipDeparted&&!['complete','onward'].includes(job?.phase)){
    rescue.stage='lost';rescue.window=14;
    displacedPassengerLoss(world,event,ship);
    recordEncounterLoss(world,event);
    for(const pilot of world.pilots.values())if(member(rescue,pilot))
      radioLog(pilot,event,'Freighter lost. The rescue contract closed without a completion payment.');
  }else if(rescue.stage==='under-fire' && (['recovery','inspection'].includes(event.mode)?rescue.assisted:
    ['breakout','escort'].includes(event.mode)?event.extracted:!event.attackerIds.some(id=>active(findShip(world,id))))){
    rescue.stage='safe';rescue.window=claimWindow;
    const crew=rescue.crew.filter(m=>job?civilianEscortEligible(m)&&(job.kind==='gate'?m.atHandoff:job.elapsed-m.coverAt<=5):
      m.engaged&&!m.barred);
    const remaining=rescue.budget-(rescue.advanced?advance:0);
    for(const [i,row] of crew.entries()){
      row.eligible=true;
      row.share=Math.floor(remaining/crew.length)+Number(i<remaining%crew.length);
    }
  }else if(rescue.stage==='under-fire'){
    rescue.elapsed=(rescue.elapsed??0)+dt;
    if(rescue.elapsed>=(rescue.window===trackedTimeout?trackedTimeout:rescueTimeout)){
      rescue.stage='relieved';rescue.window=14;
      for(const pilot of world.pilots.values())if(member(rescue,pilot))
        radioLog(pilot,event,'The rescue window expired. No completion payment was authorized.');
    }
  }
  if(rescue.stage==='under-fire')return false;
  if(rescue.stage==='safe'){
    if(job?.phase==='complete')payCivilianEscort(world,event);
    else if(!job)for(const pilot of world.pilots.values())recommend(pilot,event,member(rescue,pilot));
  }
  rescue.window=Math.max(0,rescue.window-dt);
  return rescue.window<=0;
}

export function distressHit(world,pilot,ship){
  const event=world.frontierEncounter;
  if(!pilot?.account || event?.type!=='distress' || ship.frontierEventId!==event.id || !event.rescue)return;
  const rescue=event.rescue;
  if(ship.id===event.freighterId||ship.id===event.escort?.receiverId){
    const row=member(rescue,pilot,true);
    if(!row.barred)radioLog(pilot,event,'You fired on the freighter. Its captain has refused your rescue claim.');
    row.barred=true;
  }else if(rescue.stage==='under-fire' && event.attackerIds.includes(ship.id)){
    member(rescue,pilot,true).engaged=true;
  }
}

export function distressView(world,pilot,{direct=false}={}){
  const view=distressChannel(world,pilot,direct)?.view;
  if(view?.broadcast&&!view.paid&&(view.stage==='under-fire'||view.stage==='safe'))return view;
  return passengerPodView(world,pilot)??view??null;
}

function distressChannel(world,pilot,direct){
  const event=world.frontierEncounter;
  if(!flying(pilot) || event?.type!=='distress' || !event.rescue || worldRegions.get(world)?.trainingReplay)return null;
  const rescue=event.rescue,ship=findShip(world,event.freighterId),row=member(rescue,pilot);
  const live=!!alive(ship);
  const range=live?distance(pilot,ship):Infinity;
  // The emergency broadcast has a local range. A direct call reaches the freighter anywhere in this system.
  const onAir=!!row || rescue.stage==='under-fire' && live &&
    (!!event.relaySystem || range<=(event.relay?8000:5000));
  const broadcast=onAir && !holdCall(world,pilot,event.id,!!(row?.answered||row?.engaged||row?.eligible||row?.advanced));
  if(!broadcast && !(direct && live && (rescue.stage==='under-fire' || rescue.stage==='safe')))return null;
  const callsign=rescue.captain && rescue.captain!=='Unknown'?'Captain '+rescue.captain:rescue.shipName;
  const attackers=event.attackerIds.map(id=>findShip(world,id)).filter(active);
  const nearest=attackers.sort((a,b)=>distance(a,pilot)-distance(b,pilot))[0];
  const recovery=event.mode==='recovery',breakout=event.mode==='breakout';
  const civilian=civilianIncident(event.theme),escort=event.mode==='escort';
  const job=event.escort;
  const escortInfo=job&&civilianEscortView(event,ship,findShip(world,job.receiverId),pilot);
  const respondRange=escort?escortRange:assistRange;
  const terms=job?rescue.budget+' cr shared by the crew, paid automatically on confirmed '+(job.kind==='clinic'?'transfer.':'departure.'):
    civilian?rescue.budget+' cr for '+(escort?'the escort crew.':'the first pilot to assist.')+' Hail after assisting to review terms.':
    recovery?rescue.budget+' cr for the first pilot to assist. Hail again to collect.':
    rescue.advanced?'Defenders split the remaining '+(rescue.budget-advance)+' cr.':
    'Defenders split '+rescue.budget+' cr. I can advance '+advance+' cr of it right now.';
  const eligible=!job&&rescue.stage==='safe' && rescue.window>0 && live && !!row?.eligible && !row.paid && !row.barred;
  const canBookOnward=job&&rescue.stage==='under-fire'&&live&&!job.failed&&!row?.barred&&
    !rescue.crew.some(member=>member.answered);
  const onward=canBookOnward&&transitOffer(world,pilot,event,0,range,'freighter',
    {payOnDelivery:true,pickupLabel:job.medical?'clinic transport':'diplomatic courier'});
  const offers=eligible?rescueOffers(event,pilot,row.share,world,range):onward?[onward]:[];
  const claim=offers.find(offer=>offer.action==='rescue-claim');
  const choices=claim?[]:offers;
  let line;
  if(rescue.stage==='lost')line='Signal lost. The freighter was destroyed.';
  else if(rescue.stage==='relieved')line=job?.failed??'Window’s expired. The insurer’s closed the claim.';
  else if(row?.barred)line='You shot at us! Stay away from my crew.';
  else if(rescue.stage==='safe'){
    line=job?(pilot.account.rescueReport?.eventId===event.id?pilot.account.rescueReport.line:'The escort has concluded.'):
      row?.paid?'You’re paid. Thanks again. Fly safe.':rescue.window<=0?'The rescue claim window has closed.':row?.eligible?
      'We’re safe. The Guild’s logged your commendation. Hail us for your '+row.share+' cr before we jump.':
      'We made it. The fee is reserved for the rescue crew.';
  }else{
    const opening=!row?.answered && !row?.engaged && !rescue.assisted && rescueOpening(world,event);
    if(job){
      const destination=job.receiverName+' at '+job.destinationName+'.';
      const context=job.medical?(job.kind==='clinic'?'A patient on life support needs to transfer to the clinic shuttle.':
        'A patient on life support needs an escort to the jumpgate. The relief cutter will accompany the transport.'):
        'The courier has a diplomatic delegate aboard. Escort the courier to its relief cutter.';
      line=row?.answered?(escortInfo.departing?job.receiverName+' is making for the outbound jumpgate.':destination)+
        ' The convoy has '+escortInfo.distance+' m left. '+(job.hold??'Stay within '+escortRange+' m of the convoy.'):
        context+' Escort for '+escortInfo.distance+' m to meet '+destination+' Hail within '+escortRange+' m to take escort duty.';
    }else if(civilian)line=event.theme.brief+' '+(rescue.assisted?'Transfer ready. Hail again once the offer opens.':
      escort&&row?.answered?'Stay within '+escortRange+' m until we reach the rendezvous.':
        'Hail within '+respondRange+' m to '+(escort?'take escort duty.':'assist.'));
    else if(recovery)line=rescue.assisted?'Restarting drives. Stand by.':'Drive failure. Approach within '+assistRange+' m and hail to help restart our drives.';
    else if(breakout)line=escortOrder(attackers.length);
    else if(!attackers.length)line='No attackers in sight. Stand by.';
    else if(opening || row?.answered || row?.engaged)
      line='Keep the raiders off our hull. '+attackers.length+' attacker'+(attackers.length===1?'':'s')+' still out there. Hail when it’s clear.';
    else line=(event.relay?event.relay+' relaying. ':'')+'Mayday, mayday. Raiders on us, and we’ve no real guns. Anyone out there?';
    if(opening)line=opening+' '+line;
    if(pilot.account.encounterHistory?.some(r=>r.systemId===world.systemId && r.id!==event.id && r.id.includes('-frontier-')))
      line='The Guild remembers your last rescue here. '+line;
  }
  if(!job&&choices.length)line='We’re safe. Hail us to decide who takes the transfer and collect your rescue fee.';
  const canRespond=rescue.stage==='under-fire' && live && !row?.barred &&
    (civilian?!rescue.assisted&&range<=respondRange:!recovery||!rescue.assisted&&range<=assistRange);
  const canTrack=!!civilian && event.attackerIds.length===0 && rescue.stage==='under-fire' && live &&
    broadcast && !row?.barred && !rescue.assisted && !row?.answered && rescue.window!==trackedTimeout;
  const view={id:event.id,freighterId:event.freighterId,name:rescue.shipName,callsign,stage:rescue.stage,line,terms,
    ...(row?.paid&&rescue.stage==='safe'&&{acknowledgement:job?line:rescueThanks(event)}),
    distance:Number.isFinite(range)?Math.round(range):null,attackerId:nearest?.id,attackerName:nearest?.name,attackerIds:attackers.map(ship=>ship.id),
    ...(event.mode && {mode:event.mode}),
    canAccept:canRespond && !row?.answered,canAdvance:canRespond && !civilian && !recovery && !rescue.advanced,
    ...(civilian&&{family:civilian.id,title:event.theme.title,acceptLabel:civilian.accept??'Offer escort',canTrack,respondRange}),
    ...(escortInfo&&{escort:escortInfo}),
    canClaim:!!claim,claimTerms:claim?.terms,
    ...(choices.length && {subject:event.theme.title,choices:choices.map(({action,label,terms,blocked})=>({action,label,terms,...(blocked&&{blocked})}))}),
    advance,share:row?.share??0,claimSeconds:rescue.stage==='safe'?Math.ceil(rescue.window):null,
    broadcast,answered:!!row?.answered,advanced:!!row?.advanced,paid:!!row?.paid};
  return {view,offers};
}

export function distressHail(world,pilot,order,commit){
  const pod=passengerPodHail(world,pilot,order,commit);
  if(pod)return pod;
  const event=world.frontierEncounter;
  const action=order.action;
  const command=typeof action==='string' && action.startsWith('rescue-');
  if(order.kind!=='traffic' || event?.type!=='distress' || event.freighterId!==order.id || !event.rescue)
    return command?{name:'Flight communications',line:'This distress channel has closed.'}:undefined;
  const channel=distressChannel(world,pilot,true);
  if(!channel)return {name:event.rescue.shipName,line:'We never made a deal with you. Nothing to settle.'};
  const {view,offers}=channel;
  const reply=line=>({name:view.callsign,line});
  if(!command)return reply(view.stage==='under-fire'?view.line+' '+view.terms:view.line);
  if(order.eventId!==event.id)return reply('That offer’s expired. Things changed out here.');
  if(action==='rescue-track'){
    if(!view.canTrack)return reply(view.line);
    event.rescue.window=trackedTimeout;
    try{commit?.();}
    catch{
      delete event.rescue.window;
      return reply('Could not record the intercept course. Try again.');
    }
    return reply('Course acknowledged. The contact can hold for another minute and a half.');
  }
  if(action==='rescue-accept' && !view.canAccept || action==='rescue-advance' && !view.canAdvance ||
     action==='rescue-claim' && !view.canClaim)
    return reply(view.line);
  const offer=offers.find(item=>item.action===action);
  if(offer?.blocked)return reply(offer.blocked);
  if(!offer && !['rescue-accept','rescue-advance'].includes(action))return reply('That transfer is unavailable. Check the current rescue terms.');
  const before=structuredClone(event.rescue),balance=pilot.account.credits,report=pilot.account.rescueReport;
  const priorEscort=event.escort&&structuredClone(event.escort),priorExtracted=event.extracted;
  const standing=pilot.account.missionStanding,priorTransit=pilot.account.encounterTransit;
  const row=member(event.rescue,pilot,true);
  let line,undo;
  try{
    if(offer){
      const firstClaim=!event.rescue.crew.some(m=>m.paid);
      row.paid=true;
      if(action!=='rescue-claim')event.rescue.resolution=offer.resolution;
      if(offer.transit)pilot.account.encounterTransit=offer.transit;
      if(offer.transit&&event.escort){
        event.escort.phase='onward';
        event.extracted=true;
      }
      pilot.account.credits+=offer.credits;
      let notice;
      if(offer.amount){
        pilot.account.missionStanding={...standing};
        notice=standingNotices(settleStanding(pilot.account,{},[offer]))[0];
      }
      undo=recordRescue(world,pilot,event,{...offer,firstClaim});
      const next=offer.handoff==='passenger'?' No passengers taken aboard. No further action.':
        offer.handoff==='cargo'?' No cargo taken aboard. No further action.':'';
      line=offer.receipt??(offer.resolution+'. Sent '+offer.payment+'.'+next+(notice?' '+notice:''));
      const thanks=rescueThanks(event);
      if(thanks)line=thanks+' '+line;
    }else{
      row.answered=true;
      const civilian=civilianIncident(event.theme);
      if(civilian && event.mode==='escort'){
        line='Escort accepted. Hold within '+escortRange+' m. We’ll proceed to '+
          (event.escort?.destinationName??'the rendezvous')+' while you’re alongside.';
      }else if(event.mode==='recovery'||civilian&&event.mode==='inspection'){
        event.rescue.assisted=true;
        row.engaged=true;
        line=civilian?.response??'Power link established. We can restart the drives. Hail us again for payment.';
      }else if(action==='rescue-advance'){
        row.advanced=true;event.rescue.advanced=true;pilot.account.credits+=advance;
        line=advance+' cr transferred. The rest when my crew’s safe. '+
          (event.mode==='breakout'?escortOrder(view.attackerIds.length):'Keep the raiders off our hull.');
      }else if(event.mode==='breakout')line=escortOrder(view.attackerIds.length);
      else line=view.attackerIds.length?'Copy. Thank God. Hit them, and hail us once the last one breaks off.':'No attackers in sight. Stand by.';
    }
    radioLog(pilot,event,line);
    commit?.();
  }catch{
    undo?.();
    event.rescue=before;pilot.account.credits=balance;
    if(priorEscort)event.escort=priorEscort;
    if(priorExtracted===undefined)delete event.extracted;else event.extracted=priorExtracted;
    if(offer?.transit){
      if(priorTransit===undefined)delete pilot.account.encounterTransit;else pilot.account.encounterTransit=priorTransit;
    }
    if(standing===undefined)delete pilot.account.missionStanding;else pilot.account.missionStanding=standing;
    if(report===undefined)delete pilot.account.rescueReport;else pilot.account.rescueReport=report;
    return reply('Could not record the rescue order. Hail again to retry.');
  }
  return reply(line);
}
