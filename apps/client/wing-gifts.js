function describe(gift) {
  const {item}=gift;
  const count=['credits','crates','ore'].filter(key=>gift[key]).map(key=>gift[key]+' '+key);
  if (item) {
    const flags=[item.stolen && 'stolen',item.illegal && 'illegal'].filter(Boolean);
    const condition=item.condition!==undefined ? ' · condition '+item.condition : '';
    count.push(item.name+' · '+(item.rarity==='Regular'?'Common':item.rarity)+' · '+(item.category==='certificate'?'hull certificate':item.category)+
      ' · stat '+JSON.stringify(item.stat)+condition+(flags.length?' · '+flags.join(', '):''));
  }
  return count.join(' + ');
}

export function createWingGiftDesk(send) {
  const pane=document.createElement('details');
  pane.hidden=true;
  pane.innerHTML=`<summary>Wing gifts and deposits</summary><form>
    <label>Known pilot<select name="recipient" required></select></label>
    <label>Action<select name="kind"><option value="sendCredits">Send credits</option><option value="deposit">Deposit a physical gift</option></select></label>
    <label>Credits<input name="credits" type="number" min="1" max="1000000" step="1"></label>
    <div class="physicalGift" hidden>
      <label>Crates<input name="crates" type="number" min="0" max="1000000" value="0" step="1"></label>
      <label>Ore crates<input name="ore" type="number" min="0" max="1000000" value="0" step="1"></label>
      <label>Stored equipment<select name="equipment"></select></label>
    </div>
    <p class="giftBerth"></p><button type="submit">Review gift</button></form>
    <div class="giftReview"></div><p class="giftNotice" role="status"></p><div class="giftClaims"></div>`;
  document.querySelector('#atlasWing').append(pane);
  const form=pane.querySelector('form');
  const {recipient,kind,credits,crates,ore,equipment:item}=form.elements;
  const physical=pane.querySelector('.physicalGift');
  const berth=pane.querySelector('.giftBerth');
  const review=pane.querySelector('.giftReview');
  const notices=pane.querySelector('.giftNotice');
  const claims=pane.querySelector('.giftClaims');
  let state,seq=0,oldRoster,oldItems,oldClaims;
  const submit=data=>send({...data,seq:++seq});
  const append=(root,tag,text)=>{
    const element=document.createElement(tag);
    element.textContent=text;root.append(element);
    return element;
  };
  const button=(root,label,action)=>{
    const control=append(root,'button',label);
    control.type='button';control.onclick=action;
  };
  function hint() {
    const deposit=kind.value==='deposit';
    physical.hidden=!deposit;
    credits.closest('label').hidden=deposit;
    credits.disabled=deposit;
    berth.textContent=deposit ?
      (state?.berth ? 'Deposit berth: '+state.berth+'. The recipient must collect the gift there.' : 'Dock at an open public berth to deposit a physical gift.') :
      'Credits arrive in the pilot’s account, including while they are offline.';
    form.querySelector('button').disabled=!state?.roster.length || (deposit && !state.berth);
  }
  form.addEventListener('input',()=>{review.replaceChildren();hint();});
  form.onsubmit=event=>{
    event.preventDefault();
    const contact=state?.roster.find(entry=>entry.handle===recipient.value);
    if (!contact) return;
    const deposit=kind.value==='deposit';
    const chosen=deposit && state.items.find(entry=>entry.id===item.value);
    const data=!deposit ?
      {action:'sendCredits',to:contact.handle,credits:credits.valueAsNumber} :
      {action:'deposit',to:contact.handle,portId:state.berthId,crates:crates.valueAsNumber,ore:ore.valueAsNumber,itemId:chosen?.id};
    const text=describe({...data,item:chosen});
    review.replaceChildren();
    if (!text) return append(review,'p','Enter an amount or choose a stored item.');
    const reviewedBerth=state.berth;
    append(review,'p',text+' for '+contact.name+' · '+contact.handle.slice(0,6)+(deposit?' · '+reviewedBerth:''));
    if (deposit && chosen) append(review,'p','Pickup does not grant fitting permissions. Check local law before carrying restricted equipment.');
    button(review,deposit?'Confirm deposit':'Confirm credit gift',()=>{
      review.replaceChildren();
      if (deposit && state.berthId!==data.portId) return append(review,'p','The deposit berth changed. Review the gift again.');
      submit(data);
    });
    button(review,'Cancel review',()=>review.replaceChildren());
  };
  return next=>{
    state=next;
    pane.hidden=!state;
    if (!state) {pane.open=false;review.replaceChildren();return;}
    seq=Math.max(seq,state.seq);
    notices.textContent=state.notice || (state.roster.length ? '' : 'Fly with another pilot once to add them to your saved roster.');
    const rosterKey=JSON.stringify(state.roster);
    if (oldRoster!==rosterKey) {
      const previous=recipient.value;
      recipient.replaceChildren(new Option('Choose a pilot',''));
      for(const p of state.roster) recipient.add(new Option(p.name+' · '+p.handle.slice(0,6)+(p.online?'':' · offline'),p.handle));
      if (state.roster.some(p=>p.handle===previous)) recipient.value=previous;
      oldRoster=rosterKey;
    }
    const itemsKey=JSON.stringify(state.items);
    if(oldItems!==itemsKey){
      const previous=item.value;
      item.replaceChildren(new Option('None',''));
      for(const equipment of state.items)item.add(new Option(describe({item:equipment}),equipment.id));
      if(state.items.some(equipment=>equipment.id===previous))item.value=previous;
      oldItems=itemsKey;
    }
    hint();
    const claimKey=JSON.stringify([state.claims,state.receipts]);
    if (claimKey===oldClaims) return;
    oldClaims=claimKey;
    claims.replaceChildren();
    for(const gift of [...state.claims,...state.receipts]) {
      const row=append(claims,'p',(gift.outbound?'To ':'From ')+gift.name+' · '+describe(gift)+(gift.berth?' · '+gift.berth:'')+' · '+gift.status);
      if(gift.canClaim)button(row,'Collect gift',()=>submit({action:'claim',id:gift.id}));
      if(gift.canDecline)button(row,'Decline gift',()=>submit({action:'decline',id:gift.id}));
      if(gift.canRecall)button(row,'Recall deposit',()=>submit({action:'recall',id:gift.id}));
    }
  };
}
