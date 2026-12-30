import {describeChoice} from './mission-choice.js';
import {createParleyUi} from './npc-parley-ui.js';
import {createDuelHail} from './duel-hail.js';
import {createDistressRadio} from './distress-radio.js';
import {nextChampionGreeting} from './champion-greeting.js';
import {hostilesInSensorRange} from './music/music-director.mjs';
import {createNoticeMemory} from './notice-memory.mjs';
import {createEarlierLines,createMissionHailQueue,isBattleHail} from './mission-hail-queue.mjs';
import {createFlightRadioHud} from './flight-radio-hud.js';
import {radioPreference} from './radio-presentation.mjs';
import {createHiredRadio} from './hired-radio.js';
import {contactGroup} from './contact-groups.mjs';
import {renderContactPicker} from './contact-picker.js';
import {createTransferPanel} from './transfer-panel.js';
import {currentPsi,liaisonContacts,replyLabel} from './psi-gauge.mjs';
import {hailContactDistance,hailWaypoint} from './hail-navigation.mjs';
import './operations.css';
const get=id=>document.getElementById(id);

export function createOperations({send,sendDuel,pause,selected,radio,plot,navigateContact,plotTransfer,playTransmission,transmissionPreference=radioPreference}){
  const showTransfer=createTransferPanel(get('onwardTransfer'),plotTransfer);
  const dialog=get('flightComms'),actions=get('flightActivities'),list=get('commsContact');
  const readback=get('radioReply'),answer=get('answerHail'),shortcuts=get('trackedActions');
  const transmitButton=get('transmitHail'),navigateButton=get('navigateHail'),contactDistance=get('hailContactDistance');
  const groups=get('contactGroups');
  const memory=createNoticeMemory();
  const trade=get('hailTrade'),parley=createParleyUi(readback,list,send,radio),duels=createDuelHail(sendDuel,openComms,radio,memory);
  const distress=createDistressRadio(openComms,send,radio,plot,memory);
  const orders=get('missionOrders'),options=get('missionOptions');
  const RADIO_BACK='Radio back',RADIO_BACK_MS=6000;let radioBackUntil=0,radioSystem;
  const missionHails=createMissionHailQueue(),earlierLines=createEarlierLines();
  const hud=createFlightRadioHud(get('hud'),{focusFlight:()=>get('space').focus({preventScroll:true}),play:playTransmission});
  const replyHunter=get('replyHunter');
  let hunter;
  replyHunter.onclick=()=>{if(hunter)openComms('traffic:'+hunter.id);};
  const heard=new Set(),dismissed=new Set();
  let lastIncoming,champion,choice,beat,tradeHail,reply,replySerial=0;
  let distressId,distressUntil,hunterId,hunterUntil;
  let latest,selectionKey='',contacts=[],lastSystem,call,buttons=[],buttonKey='',navigatedKey,lastFlightSelection;
  function rememberContact(key){
    navigatedKey=key;
    lastFlightSelection=selected();
  }
  const close=()=>{if(dialog.open)dialog.close();if(actions.open)actions.close();};
  const hiredRadio=createHiredRadio({send,radio,pause,closeComms:close});
  function clearCall(){call=null;answer.hidden=true;get('replyInComms').hidden=true;}
  function reset(){
    hiredRadio.update(null);
    hunter=null;
    showTransfer(null);
    parley.clear();duels.reset();trade.hidden=true;
    distress.update(null);
    heard.clear();dismissed.clear();missionHails.reset();hud.reset();
    lastIncoming=champion=choice=beat=tradeHail=reply=distressId=distressUntil=hunterId=hunterUntil=undefined;
    close();clearCall();latest=null;selectionKey='';contacts=[];lastSystem=navigatedKey=lastFlightSelection=undefined;readback.textContent='';
    list.replaceChildren();groups.replaceChildren();groups.hidden=true;transmitButton.disabled=true;
    buttonKey='';buttons=[];shortcuts.replaceChildren();options.replaceChildren();orders.hidden=true;orders.open=false;
  }
  function openComms(preferred,forTrade=false){
    const inFlight=latest && !latest[1].docked;
    if(!inFlight)pause();
    if(actions.open)actions.close();
    if(latest)refreshContacts(...latest);
    const duel=latest?.[0].duel;
    const find=key=>contacts.find(contact=>contact.key===key);
    const specified=typeof preferred==='string';
    const flightSelection=selected();
    let contact=find(specified?preferred:flightSelection);
    if(forTrade){
      if(!contact?.canTrade)contact=contacts.find(c=>c.canTrade);
    }else if(!specified){
      const rescue=latest?.[0].distress;
      if(flightSelection!==lastFlightSelection && contact)navigatedKey=undefined;
      contact=(duel && find('pilots:'+duel.opponentId)) ?? find(navigatedKey) ?? contact ??
        (rescue && find('traffic:'+rescue.freighterId)) ?? contacts.find(c=>c.preferred);
    }
    if(contact && list.value!==contact.key){
      list.value=contact.key;
      if(!call)readback.textContent='';
      parley.clear();
    }
    if(!dialog.open){
      if(inFlight){
        // Opening the radio must leave keyboard focus and pointer lock on the flight canvas.
        get('courseReadout').before(dialog);
        dialog.querySelector('.radio-heading button').setAttribute('aria-keyshortcuts','H');
        dialog.open=true;
      }else{
        document.body.append(dialog);
        dialog.querySelector('.radio-heading button').removeAttribute('aria-keyshortcuts');
        dialog.showModal();
      }
      get('openComms').setAttribute('aria-expanded','true');
    }
    refreshActions();
    renderRadio();
    return contact;
  }
  function toggleComms(){
    if(dialog.open){dialog.close();return;}
    const current=latest?.[1],key=selected();
    const crew=latest?.[0].traffic?.find(ship=>ship.hireOwnerId===current.id && key==='traffic:'+ship.id);
    if(crew && current.account?.hires?.some(hire=>hire.id===crew.hireId)){
      hiredRadio.open(crew.hireId);
      return;
    }
    const contact=openComms();
    const pilot=latest?.[1];
    if(!pilot || pilot.docked || pilot.jump || pilot.trainingRecoverySeconds || call ||
      !contact || contact.tradeOnly || !trade.hidden || duels.hasOptions())return;
    if(!distress.hailSelected())transmit(contact);
  }
  get('openComms').onclick=toggleComms;
  // The docked "Hail contact" button was removed from the port menu; hailing is a flight control (H).
  const portComms=get('portComms');if(portComms)portComms.onclick=()=>openComms(undefined,true);
  get('openActivities').onclick=()=>{
    pause();if(dialog.open)dialog.close();
    get('noFlightActions').hidden=Array.from(get('activityControls').children).some(el=>!el.hidden&&el.textContent.trim());
    actions.showModal();
  };
  function transmit(contact){
    if(!contact)return;
    if(contact.kind==='hire')return hiredRadio.open(contact.id);
    parley.clear();
    radio?.();
    readback.textContent='Calling '+contact.name+'…';send({kind:contact.kind,id:contact.id});
  }
  transmitButton.onclick=()=>transmit(contacts.find(c=>c.key===list.value));
  navigateButton.onclick=()=>{
    if(!dialog.open || !latest || latest[1].docked || latest[1].jump)return;
    const [state]=latest;
    const contact=contacts.find(c=>c.key===list.value);
    if(!hailWaypoint(state,contact))return;
    const call=contact.kind==='traffic' && state.distress?.freighterId===contact.id ? state.distress : undefined;
    rememberContact(contact.key);
    dialog.close();
    navigateContact?.(contact,call);
  };
  function refreshActions(){
    if(!latest)return;
    const contact=contacts.find(c=>c.key===list.value);
    const label=contact?.kind==='hire'?'Crew orders':'Transmit hail';
    if(transmitButton.textContent!==label)transmitButton.textContent=label;
    for(const button of groups.childNodes){
      const active=button.name===(contact?.group??contact?.kind);
      if(button.active!==active){button.active=active;button.setAttribute('aria-pressed',String(active));}
    }
    trade.hidden=!contact?.canTrade || !!latest[0].exchange;
    transmitButton.hidden=!!latest[1].docked || !!contact?.tradeOnly;
    const waypoint=dialog.open && !latest[1].docked && !latest[1].jump && hailWaypoint(latest[0],contact);
    navigateButton.hidden=!waypoint;
    const range=hailContactDistance(latest[1],waypoint);
    contactDistance.hidden=!range;
    if(contactDistance.textContent!==range)contactDistance.textContent=range;
    duels.update(latest[0],latest[1],contact);
    distress.refresh();
  }
  list.addEventListener('change',()=>{rememberContact(list.value);readback.textContent='';refreshActions();});
  trade.onclick=()=>{
    const contact=contacts.find(c=>c.key===list.value);
    if(contact?.canTrade){radio?.();send({kind:contact.kind,id:contact.id,action:'tradeRequest'});}
  };
  answer.onclick=()=>{
    if(!call)return;
    const id=call.id;clearCall();openComms('pilots:'+id);send({kind:'reply',id});
  };
  get('replyInComms').onclick=()=>answer.click();
  dialog.addEventListener('close',()=>{get('openComms').setAttribute('aria-expanded',String(dialog.open));refreshActions();renderRadio();});
  for(const panel of [dialog,actions])panel.addEventListener('close',()=>{
    if(!get('hud').hidden && !document.querySelector('dialog:modal'))get('space').focus({preventScroll:true});
  });
  function receive(message){
    if(!message||typeof message.line!=='string')return;
    if(message.patrolResult&&(call||message.patrolResult!==list.value))return;
    const duplicate=distress.duplicatesReply(message),label=replyLabel(message);
    const line=message.line+(label?' ('+label+')':'');
    readback.textContent=duplicate?'':message.name+' · '+line;
    parley.receive(message);
    if(!duplicate&&latest&&!latest[1].docked){
      const contact=contacts.find(entry=>entry.key===list.value);
      reply={id:'reply:'+ ++replySerial,speaker:message.name,text:line,readback:readback.textContent,
        faction:message.faction??contact?.faction,channel:'direct',expiresAt:Date.now()+12000};
      renderRadio();
    }else if(!duplicate)radio?.();
  }
  function refreshContacts(state,pilot,destination){
    contacts=[];
    for(const [kind,entities] of [['port',state.sites.filter(site=>site.kind==='port')],['pilots',state.pilots],
      ['traffic',state.traffic??[]],['targets',state.targets??[]]]){
      for(const entity of entities){
        if(entity.hireOwnerId!=null)continue;
        if(entity.id===pilot.id||entity.jump||entity.hp===0||entity.trainingRecoverySeconds)continue;
        if(pilot.docked ? kind!=='pilots'||!entity.docked||pilot.portId!==entity.portId : entity.docked)continue;
        contacts.push({kind,id:entity.id,key:kind+':'+entity.id,name:entity.name,faction:entity.faction,group:contactGroup(kind,entity,state,pilot),
          canTrade:kind==='pilots'||kind==='traffic' && entity.merchant && !entity.disabled && !entity.withdrawal,
          preferred:entity.id===destination?.id});
      }
    }
    // Psi Corps liaison (P6, tier 1 or more): one extra entry in the port group for each Earth-held port in this system.
    if(!pilot.docked)for(const entry of liaisonContacts(currentPsi(),state.sites))contacts.push({...entry,preferred:false});
    for(const member of state.party??[]){
      if(member.id===pilot.id || contacts.some(c=>c.kind==='pilots' && c.id===member.id))continue;
      contacts.push({kind:'pilots',id:member.id,key:'pilots:'+member.id,name:member.name+' · trade channel',tradeOnly:true,canTrade:true});
    }
    // Use the same duty roster as Shift+H, even when an escort is in transit.
    if(!pilot.docked)for(const hire of pilot.account.hires??[])
      contacts.push({kind:'hire',group:'escorts',id:hire.id,key:'hire:'+hire.id,name:hire.name});
    const key=contacts.map(c=>[c.key,c.group,c.name].join(' ')).join('|');
    if(key!==selectionKey){
      const previous=list.value;selectionKey=key;
      renderContactPicker(list,groups,contacts);
      if(contacts.some(c=>c.key===previous))list.value=previous;
      else if(previous){parley.clear();if(!call)readback.textContent='';}
      transmitButton.disabled=!contacts.length;
    }
  }
  function renderRadio(){
    if(!latest)return;
    const [state,pilot]=latest,now=Date.now();
    // On a flown hyperspace lane the calls from the systems it passes still come in.
    const canShow=!pilot.docked&&(!pilot.jump||state.hyper?.state==='lane'&&!state.hyper.dropping)&&!pilot.trainingRecoverySeconds;
    const mission=missionHails.update(state.missionHails,canShow,!!choice||!!beat?.dialogue,transmissionPreference());
    if(!canShow){hud.render();readback.dataset.mirrored='false';return;}
    const lines=mission.message?.lines??[];
    const scripted=earlierLines.lead(lines,now);
    const ambient=lines.findLast(isBattleHail);
    const missionView=line=>line&&{...line,...(line.lamp&&{silent:true}),channel:line.channel??(isBattleHail(line)?'battle':'mission'),dismiss:()=>{missionHails.dismiss();renderRadio();}};
    const callView=call&&{id:'pilot:'+call.id+':'+call.until,speaker:call.name,text:'Requesting contact on the local flight channel.',
      readback:call.name+' · Requesting contact on the local flight channel.',channel:'direct',controls:answer};
    const duel=duels.hail();
    // A step that asks for silence (its `radio` is clear): a relayed mayday or a captain's greeting waits until it is over. With a dead radio
    // (packages/sim/radio-silence.mjs) nobody calls at all, and the box shows a flat line whenever nothing reaches the pilot.
    const quiet=state.missionSystem?.active?.radio,dead=quiet?.dead===true;
    if(dead)radioBackUntil=now+RADIO_BACK_MS;
    // For a few seconds after a dead radio the box says that it works again, over the first call if there is one.
    const back=!dead&&now<radioBackUntil&&state.systemId===radioSystem,rescue=quiet?undefined:distress.hail();
    if(rescue&&rescue.id!==distressId){distressId=rescue.id;distressUntil=now+12000;}
    const warrant=hunter&&{id:'warrant:'+(hunter.bountyContract??hunter.id),source:'warrant',speaker:hunter.name,title:'Incoming demand',
      text:hunter.bountyHail||'Local warrant confirmed. Hail to negotiate a payoff.',faction:hunter.faction,channel:'direct',controls:replyHunter};
    if(warrant&&warrant.id!==hunterId){hunterId=warrant.id;hunterUntil=now+12000;}
    if(reply?.expiresAt<=now)reply=undefined;
    if(champion?.expiresAt<=now)champion=undefined;
    const beatView=beat?.line&&{...beat.line,id:'beat:'+beat.id,source:'beat',channel:'mission'};
    let hail=(dead?[choice,beatView,!dialog.open&&duel?.needsReply&&duel,tradeHail?.needsReply&&tradeHail,reply,missionView(scripted),
      !beat&&{id:'radio-dead',source:'silence',speaker:quiet.label,silent:true,ownDismiss:true}]:
      [choice,beatView,!beat?.dialogue&&callView,!dialog.open&&duel?.needsReply&&duel,tradeHail?.needsReply&&tradeHail,reply,
      missionView(scripted),now<distressUntil&&rescue,now<hunterUntil&&warrant,missionView(ambient),rescue,warrant,!dialog.open&&duel,tradeHail,champion])
      .find(row=>row&&!dismissed.has(row.id));
    if(dead)radioSystem=state.systemId;
    if(back&&!beat)hail=hail?{...hail,title:hail.title??RADIO_BACK}:{id:'radio-back',source:'silence',speaker:RADIO_BACK,silent:true,ownDismiss:true};
    // A fleet entering together gets one voice. A snapshot gap or a dock cycle does not replay a captain's introduction.
    // Nobody introduces himself in the middle of a battle, near the pilot or a few kilometres off, or over a story shot.
    const fighting=state.missionSystem?.active?.music==='battle'||hostilesInSensorRange(state,pilot);
    if(!hail&&!quiet&&!beat&&!dialog.open&&!fighting){
      const first=nextChampionGreeting([state.targets,state.traffic],heard,pilot?.account);
      if(first){
        if(heard.size>=128)heard.delete(heard.values().next().value);
        heard.add(first.ship.id);
        champion={id:'champion:'+first.ship.id,speaker:first.greeting.captain,title:first.ship.name,
          text:first.greeting.hail,faction:first.ship.faction,channel:'direct',expiresAt:now+12000};
        hail=champion;
      }
    }
    readback.dataset.mirrored=String(!!hail?.readback&&readback.textContent===hail.readback);
    if(hail&&hail!==choice&&hail!==beatView&&hail!==tradeHail&&!hail.dismiss&&!hail.ownDismiss){
      const id=hail.id;
      hail={...hail,dismiss:()=>{
        dismissed.add(id);
        if(dismissed.size>256)dismissed.delete(dismissed.values().next().value);
        renderRadio();
      }};
    }
    // A choice, a scene or a call has the box to itself.
    hud.render(hail,hail&&scripted&&hail.id===scripted.id?earlierLines(lines,scripted,now):[]);
  }
  function update(state,pilot,destination,focus,story={}){
    if(lastSystem!==state.systemId){reset();lastSystem=state.systemId;}
    if(latest && !!latest[1].docked!==!!pilot.docked)close();
    latest=[state,pilot,destination];
    choice=story.choice;
    tradeHail=story.trade;
    if('beat' in story)beat=story.beat;
    hiredRadio.update(pilot);
    hunter=!pilot.docked && !pilot.jump && !pilot.trainingRecoverySeconds &&
      state.traffic?.find(ship=>ship.bountyContract && ship.bountyTargetId===pilot.id && ship.aggressor===pilot.id &&
        !ship.disabled && !ship.destroyed && !ship.withdrawal);
    showTransfer(pilot.docked?null:pilot.account?.encounterTransit);
    distress.update(state.distress,state.frontierContact,pilot.jump?[]:state.nearbyDistress,state.distressChannel);
    if(dialog.open)refreshContacts(...latest);
    refreshActions();parley.update(state,pilot);
    if(pilot.docked||pilot.jump||pilot.trainingRecoverySeconds){if(pilot.jump||pilot.trainingRecoverySeconds)close();clearCall();champion=reply=undefined;renderRadio();return;}
    if(state.incomingHail?.until!==lastIncoming?.until || state.incomingHail?.id!==lastIncoming?.id){
      lastIncoming=state.incomingHail;
      clearCall();
      if(state.incomingHail){
        call=state.incomingHail;
        readback.textContent=call.name+' · Requesting contact on the local flight channel.';
        answer.textContent='Answer '+call.name;answer.hidden=false;get('replyInComms').hidden=false;
      }
    }
    renderRadio();
    const observationControl=get('flightObserve')?.querySelector('button:not(:disabled)')?.dataset.missionControl;
    buttons=focus?.systemId===state.systemId ? Array.from(get('activityControls').querySelectorAll('button')).filter(b=>{
      const belongs=b.closest('[data-quest]')?.dataset.quest;
      const matches=belongs===focus.id;
      return matches&&!b.closest('[hidden]')&&!b.disabled&&(!observationControl||b.dataset.missionControl!==observationControl);
    }):[];
    const impacts=buttons.map(b=>get(b.getAttribute('aria-describedby'))?.textContent || '');
    const decisionIndex=impacts.findIndex(Boolean);
    const context=buttons[decisionIndex]?.parentElement.querySelector('p:not(.choice-impact)')?.textContent ?? '';
    const next=JSON.stringify([focus?.id,context,buttons.map(b=>b.textContent),impacts]);
    if(next!==buttonKey){
      buttonKey=next;shortcuts.replaceChildren();options.replaceChildren();
      orders.open=false;orders.hidden=decisionIndex<0;
      if(context){
        const p=document.createElement('p');p.textContent=context;options.append(p);
      }
      buttons.forEach((source,i)=>{
        const control=document.createElement('button');control.type='button';control.textContent=source.textContent;
        control.onclick=()=>buttons[i]?.click();
        if(impacts[i]){
          const card=document.createElement('div');card.className='mission-option';
          card.append(control);describeChoice(control,impacts[i]);options.append(card);
        }else shortcuts.append(control);
      });
    }
  }
  return {update,receive,reset,openComms,toggleComms,openHireRadio:hiredRadio.open,
    setBeatHail:view=>{beat=view?.dialogue?view:undefined;renderRadio();},setIdentity:identity=>{memory.setIdentity(identity);missionHails.setIdentity(identity);}};
}
