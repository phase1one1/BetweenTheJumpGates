import {dealOffers} from './psi-gauge.mjs';
import {pickupRange} from '../../packages/sim/encounter-transit.mjs';

export function createParleyUi(readback,list,send,radio) {
  const button=document.createElement('button');
  button.type='button';
  button.id='payWithdrawal';
  button.hidden=true;
  readback.after(button);
  // Both station bribes and Psi Corps deals use the hail's existing choice row.
  const deals=document.createElement('div');deals.id='psiDeals';deals.hidden=true;button.after(deals);
  let offer,localExpiry,bribe,patrol,nextClickAt=0;

  function clear() {
    offer=undefined;bribe=undefined;patrol=undefined;
    button.hidden=true;
    deals.replaceChildren();deals.hidden=true;
  }
  list.addEventListener('change',clear);
  button.onclick=()=>{
    if (!offer || button.disabled) return;
    button.disabled=true;
    radio?.();
    send({...offer,action:'pay-withdrawal'});
  };
  function showBribe(quote){
    if(quote.kind!=='port'||quote.action!=='dock-bribe'||list.value!=='port:'+quote.id||
      !Number.isSafeInteger(quote.token)||![1,2,3].includes(quote.tier)||
      !Number.isSafeInteger(quote.price)||quote.price<=0||
      !Number.isFinite(quote.chance)||quote.chance<=0||quote.chance>100)return;
    const choice=document.createElement('button');
    choice.type='button';choice.disabled=true;
    const label='Offer '+quote.price+' cr bribe · '+(quote.chance===100?'Guaranteed':quote.chance+'% chance');
    choice.textContent=label;
    localExpiry=Date.now()+120000;
    bribe={quote,choice,label,sent:false};
    choice.onclick=()=>{
      if(bribe?.choice!==choice||choice.disabled||bribe.sent||Date.now()<nextClickAt||Date.now()>=localExpiry||list.value!=='port:'+quote.id)return;
      // A fast refusal may replace this button under a double click with a more expensive offer.
      nextClickAt=Date.now()+650;
      bribe.sent=true;choice.disabled=true;choice.textContent='Awaiting docking control…';
      radio?.();send(quote);
    };
    deals.append(choice);deals.hidden=false;
  }
  function showPatrol(quote){
    const {kind,id,token,name,line,choices}=quote;
    const key=kind+':'+id;
    if(list.value!==key)return;
    patrol=quote;
    localExpiry=Date.now()+30000;
    readback.textContent+='\n'+name+' patrol · '+line;
    if(choices.length){
      for(const [index,{service,label,disabled}] of choices.entries()){
        const choice=document.createElement('button');
        // Keep shortcut identities stable across quote refreshes.
        choice.id='patrolChoice'+index;
        choice.type='button';choice.className='patrol-choice';choice.disabled=!!disabled;
        choice.textContent=label+(disabled?' · Short of funds':service==='defend'||service==='escort'?' · Free':'');
        choice.onclick=()=>{
          if(patrol!==quote||list.value!==key||choice.disabled)return;
          if(Date.now()>=localExpiry)return expirePatrol();
          clear();radio?.();readback.textContent='Calling patrol…';
          send({kind,id,token,action:'patrol',service});
        };
        deals.append(choice);
      }
      deals.hidden=false;
    }
  }
  function expirePatrol(){
    clear();readback.textContent='Hail again for current patrol availability.';
  }
  function receive(message) {
    clear();
    if(message.patrol)return showPatrol(message.patrol);
    if(message.dockBribe)return showBribe(message.dockBribe);
    const psi=dealOffers(message);
    if(psi.length){
      for(const entry of psi){
        const choice=document.createElement('button');choice.type='button';choice.textContent=entry.label;
        choice.onclick=()=>{if(choice.disabled)return;for(const other of deals.children)other.disabled=true;radio?.();send({kind:entry.kind,id:entry.id,action:'psi-deal',deal:entry.deal});};
        deals.append(choice);
      }
      deals.hidden=false;
    }
    const next=message.withdrawalOffer;
    if (!next || list.value!==next.kind+':'+next.id) return;
    offer=next;
    if(next.eventId){
      const giveUp=document.createElement('button');
      giveUp.type='button';giveUp.className='transfer-choice';giveUp.textContent='Surrender transfer within '+pickupRange+' m · lose delivery fee';
      giveUp.onclick=()=>{
        if(offer!==next||list.value!==next.kind+':'+next.id||Date.now()>=localExpiry)return;
        clear();radio?.();send({...next,action:'surrender-transfer'});
      };
      deals.append(giveUp);deals.hidden=false;
    }
    localExpiry=Date.now()+30000;
    button.textContent='Pay '+next.price+' cr for withdrawal';
    button.disabled=false;
    button.hidden=false;
  }
  function update(state,pilot) {
    if(patrol){
      if(pilot.docked||pilot.jump||pilot.trainingRecoverySeconds||list.value!==patrol.kind+':'+patrol.id)return clear();
      if(Date.now()>=localExpiry)expirePatrol();
      return;
    }
    if(bribe){
      const {quote,choice,label,sent}=bribe;
      const port=state.sites.find(site=>site.kind==='port'&&site.id===quote.id);
      if(pilot.docked||pilot.jump||pilot.trainingRecoverySeconds||!port||list.value!=='port:'+quote.id)return clear();
      if(Date.now()>=localExpiry){
        readback.textContent='The docking quote expired. Hail the port again for current terms.';
        return clear();
      }
      if(sent)return;
      const short=quote.price-pilot.account.credits;
      const text=label+(short>0?' · Need '+short+' more':' · Pay only if accepted');
      if(choice.textContent!==text)choice.textContent=text;
      const disabled=short>0||Date.now()<nextClickAt;
      if(choice.disabled!==disabled)choice.disabled=disabled;
      return;
    }
    if (!offer) return;
    if (Date.now()>=localExpiry) {
      readback.textContent='The withdrawal quote expired. Transmit another hail for current terms.';
      return clear();
    }
    const ship=state[offer.kind]?.find(craft=>craft.id===offer.id);
    if (!ship || ship.withdrawal || ship.disabled || pilot.docked || pilot.jump ||
        state.systemId!==offer.systemId || list.value!==offer.kind+':'+offer.id) return clear();
    const short=offer.price-pilot.account.credits;
    button.disabled=short>0;
    button.textContent=short>0?'Withdrawal costs '+offer.price+' cr · need '+short+' more':'Pay '+offer.price+' cr for withdrawal';
  }
  return {clear,receive,update};
}
