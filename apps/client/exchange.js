import {stateKey} from './state-key.js';import {inspectForPilot,inventoryArtwork} from './loot-desk.js';
import {inventoryDisplayName} from '../../packages/sim/catalog-presentation.mjs';
import {hardwareInstalled} from '../../packages/sim/hardware-inventory.mjs';
import {occupiedHold} from '../../packages/sim/cargo.mjs';
import commodities from '../../content/systems/commodities.json' with {type:'json'};
import {placeInspector} from './trade-preview-placement.mjs';
import './exchange.css';

const quantities = {credits:'Credits', crates:'Seal crates', ore:'Ore crates'};
const goods = Object.entries(commodities.goods).filter(([id])=>id!=='pressure-seals');
const empty = {credits:0,crates:0,ore:0,items:[],commodities:{}};
const hasValue = offer => Object.keys(quantities).some(key=>offer[key]>0) ||
  Object.values(offer.commodities || {}).some(qty=>qty>0) || (offer.items?.length ?? 0)>0;

function line(parent,tag,text) {
  const node=document.createElement(tag);
  if(text)node.textContent=text;
  parent.append(node);
  return node;
}

function setText(node,value) {
  if(node.textContent!==value)node.textContent=value;
}

function itemDetails(card,item,move,label,pilot) {
  inspectForPilot(card,item,pilot);
  const flags=[item.stolen && 'Stolen',item.illegal && 'Illegal',item.condition!==undefined && 'Condition '+item.condition].filter(Boolean);
  if(flags.length)line(card,'p',flags.join(' · '));
  if(move){
    const button=line(card,'button',label);
    button.dataset.tradeMove='';
    button.disabled=!!card.closest('[data-trade-pending="true"]');
    button.type='button';button.setAttribute('aria-label',label+' '+inventoryDisplayName(item));
    button.onclick=()=>move(item.id);
  }
}

function draggableItem(card,item){
  card.dataset.itemId=item.id;
  card.draggable=true;
  card.ondragstart=event=>{
    if(card.closest('[data-trade-pending="true"]')){
      event.preventDefault();
      return;
    }
    event.dataTransfer.effectAllowed='move';
    event.dataTransfer.setData('application/x-b5-item',item.id);
  };
}

function itemCard(parent,item,move,label,pilot){
  offerTile(parent,item,move,pilot,item.tradeSource??'ship',label);
}

let inspectorId=0;
function offerTile(parent,item,move,pilot,source='ship',moveLabel='Return to inventory'){
  const tile=line(parent,'article');
  tile.className='trade-offer-tile';
  tile.dataset.itemId=item.id;
  if(move)draggableItem(tile,item);
  const name=inventoryDisplayName(item);
  tile.title='From '+(source==='bonded'?'Bonded Storage':'ship locker');
  const trigger=line(tile,'button');trigger.type='button';trigger.className='trade-item-trigger';
  const art=inventoryArtwork(item);
  if(art){art.setAttribute('draggable','false');trigger.append(art);}
  line(trigger,'span',name);
  const inspector=line(tile,'section');inspector.className='trade-item-inspector trade-item loot-card';
  inspector.popover='auto';inspector.id='trade-inspect-'+(++inspectorId);
  inspector.setAttribute('aria-label',name+' details');
  trigger.setAttribute('aria-controls',inspector.id);
  trigger.setAttribute('aria-expanded','false');
  let closeTimer,openTimer;
  function close(){if(inspector.matches(':popover-open'))inspector.hidePopover();}
  function position(){
    if(!inspector.matches(':popover-open'))return;
    const place=placeInspector(tile.getBoundingClientRect(),inspector.getBoundingClientRect(),tile.closest('.trade-inventory')?.getBoundingClientRect(),tile.closest('dialog')?.querySelector('.trade-review')?.getBoundingClientRect(),{width:innerWidth,height:innerHeight});
    inspector.style.left=place.left+'px';inspector.style.top=place.top+'px';
  }
  function open(){
    clearTimeout(closeTimer);clearTimeout(openTimer);
    if(inspector.matches(':popover-open') || !tile.isConnected)return;
    if(!inspector.childElementCount){itemDetails(inspector,item,move,moveLabel,pilot);line(inspector,'p','Source · '+(source==='bonded'?'Bonded Storage':'Ship locker'));}
    inspector.showPopover();
    position();
  }
  inspector.addEventListener('toggle',event=>{
    if(event.target!==inspector)position();
  },true);
  // Hover intent: a pointer crossing other tiles on its way to the card must not swap the card.
  trigger.onpointerenter=e=>{if(e.pointerType==='mouse'){clearTimeout(openTimer);openTimer=setTimeout(open,120);}};
  trigger.onfocus=open;
  trigger.onclick=open;
  tile.onpointerenter=()=>clearTimeout(closeTimer);
  tile.onpointerleave=e=>{
    clearTimeout(openTimer);
    if(e.pointerType==='mouse' && !tile.contains(document.activeElement))closeTimer=setTimeout(close,450);
  };
  tile.onfocusout=e=>{if(!tile.contains(e.relatedTarget))close();};
  inspector.onpointerenter=()=>clearTimeout(closeTimer);
  inspector.onpointerleave=e=>{if(e.pointerType==='mouse' && !tile.contains(document.activeElement))closeTimer=setTimeout(close,250);};
  inspector.ontoggle=()=>trigger.setAttribute('aria-expanded',String(inspector.matches(':popover-open')));
  tile.addEventListener('dragstart',close);
}

function createOffer(panel,move) {
  const heading=line(panel,'h3');
  const status=line(panel,'p');
  status.className='trade-approval';
  const contents=line(panel,'div');
  let key;
  return (owner,offer,approved,active,pilot)=>{
    setText(heading,owner);
    setText(status,!active?'':approved?'Approved current offer':'Approval required');
    panel.dataset.approved=String(approved);
    const snapshot=JSON.stringify([offer,pilot?.loadoutId,pilot?.account?.installedItemId,pilot?.account?.patrons?.compact]);
    if(snapshot===key)return;
    key=snapshot;
    contents.replaceChildren();
    if(!hasValue(offer)) {line(contents,'p','Nothing offered');return;}
    const cargo=[
      ...Object.entries(quantities).filter(([id])=>offer[id]>0).map(([id,label])=>[label,offer[id]]),
      ...goods.filter(([id])=>offer.commodities?.[id]>0).map(([id,good])=>[good.name,offer.commodities[id]]),
    ];
    if(cargo.length) {
      const list=line(contents,'dl');
      list.className='trade-quantities';
      for(const [label,qty] of cargo){line(list,'dt',label);line(list,'dd',String(qty));}
    }
    if(offer.items?.length){
      const grid=line(contents,'div');grid.className='trade-offer-grid';
      for(const item of offer.items)offerTile(grid,item,move,pilot,offer.itemSources?.[item.id]??item.tradeSource??'ship');
    }
  };
}

export function createExchangeDesk(send,suspendFlight,incomingHail,plotRoute,bondedStorage) {
  const trigger=document.getElementById('resumeTrade');
  const flightStatus=document.createElement('p');
  flightStatus.hidden=true;
  document.getElementById('assignment').append(flightStatus);
  const banner=document.createElement('aside');
  banner.className='trade-invitation';banner.hidden=true;
  banner.setAttribute('aria-label','Trade invitation');
  banner.innerHTML='<span role="status"></span><div class="trade-invitation-actions"><button type="button">Accept trade</button><button type="button">Decline</button></div>';
  document.body.append(banner);
  const inviteActions=banner.querySelector('.trade-invitation-actions');
  const dialog=document.createElement('dialog');
  dialog.id='playerTrade';
  dialog.setAttribute('aria-labelledby','playerTradeTitle');
  dialog.innerHTML=`
    <form method="dialog" class="trade-header"><h2 id="playerTradeTitle">Player trade</h2><button type="submit" aria-label="Close player trade">Close</button></form>
    <p class="trade-help">Credits can move between systems. To exchange equipment or cargo, dock at the same berth or meet within 80 m while both ships are below 30 m/s.</p>
    <p class="trade-notice" role="status"></p>
    <button type="button" data-trade="route" hidden>Plot route to partner</button>
    <section class="merchant-stock" hidden aria-label="Merchant manifest"><h3></h3><p></p><label>Crates to transfer <input type="number" value="1" min="1" step="1"></label><div class="trade-actions"><button type="button" data-quote="buy">Review purchase</button><button type="button" data-quote="sell">Review sale</button></div><small class="trade-limits"></small></section>
    <section class="trade-review" aria-label="Current trade">
      <p class="trade-revision"></p>
      <div class="trade-sides"><section></section><section></section></div>
      <div class="trade-actions"><button type="button" data-trade="approve">Approve current offer</button><button type="button" data-trade="cancel">Cancel trade</button></div>
    </section>
    <form class="trade-editor">
      <fieldset><legend>Credits and cargo</legend><div class="trade-inputs"></div><div class="trade-actions"><button type="submit">Open trade</button></div></fieldset><section class="trade-inventory" aria-label="Your inventory"></section>
    </form>`;
  document.body.append(dialog);
  const q=selector=>dialog.querySelector(selector);
  const editor=q('.trade-editor'),manifest=q('.merchant-stock'),quantity=manifest.querySelector('input');
  const inventory=q('.trade-inventory'),inputs=q('.trade-inputs'),notice=q('.trade-notice');
  const custody=line(editor,'section');custody.className='trade-custody';editor.insertBefore(custody,inventory);
  const sourceLabel=line(custody,'label','Offer outfits from '),sourceMenu=line(sourceLabel,'select');sourceMenu.add(new Option('Ship','ship'));sourceMenu.add(new Option('Bonded Storage','bonded'));sourceMenu.setAttribute('aria-label','Offered outfit source');
  const receiveLabel=line(custody,'label','Receive outfits into '),receiveMenu=line(receiveLabel,'select');receiveMenu.add(new Option('Ship locker','ship'));receiveMenu.add(new Option('Bonded Storage','bonded'));receiveMenu.setAttribute('aria-label','Received outfit destination');
  const custodyNote=line(custody,'small','Cargo always goes aboard. Bonded Storage trades work in flight.');
  const formFields=editor.querySelector('fieldset');
  const approve=q('[data-trade=approve]'),cancel=q('[data-trade=cancel]');
  const publish=editor.querySelector('button[type=submit]');
  const [mine,theirs]=dialog.querySelectorAll('.trade-sides > section');
  const ownPanel=createOffer(mine,id=>moveItem(id,false)), peerPanel=createOffer(theirs);
  function dropZone(node,add){
    node.ondragover=event=>{
      if(!pending && event.dataTransfer.types.includes('application/x-b5-item'))event.preventDefault();
    };
    node.ondrop=event=>{
      event.preventDefault();moveItem(event.dataTransfer.getData('application/x-b5-item'),add);
    };
  }
  dropZone(mine,true);dropZone(inventory,false);
  let pilot,offer,stockKey,seq=0,pending,peer,peerSystem,requestedBankRevision,remote=false,receiptUntil=0,flightHail;
  const route=q('[data-trade=route]');
  route.onclick=()=>{if(peerSystem && plotRoute?.(peerSystem))dialog.close();};
  let quantityInputs=new Map(),selected=new Set();

  function ownOffer() {return (offer?.from===pilot?.id ? offer.give : offer?.ask) || empty;}
  function draftNumbers() {return new Map(Array.from(quantityInputs,([id,input])=>[id,input.value]));}

  function stock() {
    const a=pilot?.account || {};
    const bank=bondedStorage?.tradeView?.(),items=(a.items || []).filter(item=>item.tradeable && item.id!==a.installedItemId && !hardwareInstalled(a,item.id)).map(item=>({...item,tradeSource:'ship'}));
    if(bank?.available)items.push(...bank.items.filter(item=>item.tradeable).map(item=>({...item,tradeSource:'bonded'})));
    for(const item of ownOffer().items??[])if(!items.some(i=>i.id===item.id))items.push({...item,tradeSource:ownOffer().itemSources?.[item.id]??'ship'});
    return {
      items,
      quantities:[
        ...Object.entries(quantities).map(([id,label])=>({id,label,available:a[id] || 0})),
        ...goods.filter(([id])=>a.commodityCargo?.[id] || ownOffer().commodities?.[id]).map(([id,good])=>({
          id,label:good.name,available:a.commodityCargo?.[id] || 0,commodity:true,
        })),
      ],
    };
  }

  function renderEditor(preserve=false) {
    const {items,quantities:available}=stock();
    selected=preserve ? new Set(items.filter(item=>selected.has(item.id)).map(item=>item.id)) : new Set(ownOffer().items?.map(item=>item.id));
    const prior=preserve ? draftNumbers() : new Map();
    inputs.replaceChildren();inventory.replaceChildren();
    quantityInputs=new Map();
    for(const {id,label,available:amount,commodity} of available) {
      const row=line(inputs,'label');
      const field=line(row,'span',label);
      const count=line(row,'small',amount+' available');
      const input=line(row,'input');
      input.type='number';input.min='0';input.max=String(amount);input.step='1';
      input.value=prior.get(id) ?? String((commodity ? ownOffer().commodities?.[id] : ownOffer()[id]) ?? 0);
      input.dataset.commodity=String(!!commodity);
      field.id='tradeQuantity-'+id;
      count.id='tradeStock-'+id;
      input.setAttribute('aria-labelledby',field.id);
      input.setAttribute('aria-describedby',count.id);
      input.required=true;
      quantityInputs.set(id,input);
    }
    line(inventory,'h3',sourceMenu.value==='bonded'?'Your Bonded Storage':'Your ship locker');
    line(inventory,'p','Drag equipment into your offer, or use the item buttons.');
    const shown=items.filter(i=>i.tradeSource===sourceMenu.value&&!selected.has(i.id));
    const stockGrid=line(inventory,'div');stockGrid.className='trade-offer-grid';
    for(const item of shown)itemCard(stockGrid,item,id=>moveItem(id,true),'Offer',pilot);
    if(!shown.length)line(inventory,'p',sourceMenu.value==='bonded'&&!bondedStorage?.tradeView?.()?.available?'Loading your Bonded Storage.':'No more outfits here to offer.');
    stockKey=stateKey({items,quantities:available});
  }

  function submit(action,fields={}) {
    if(!pilot || pending)return;
    pending={action,seq:++seq,revision:offer?.revision};
    send({action,seq,...fields});
    render();
  }
  function render() {
    const invite=offer?.kind==='invitation',merchant=offer?.merchant;
    const active=!!offer && !invite;
    const isSender=offer?.from===pilot?.id;
    const approved=!!offer?.approvals?.[pilot?.id];
    const busy=!!pending;
    // Bonded items move inside guild custody; only cargo and ship-locker items need a meeting.
    const shipGoods=b=>hasValue({...b,credits:0,items:(b?.items??[]).filter(i=>(b.itemSources?.[i.id]??i.tradeSource??'ship')==='ship')});
    const physical=offer?.kind==='player' && [offer.give,offer.ask].some(shipGoods);
    const range=peer && pilot ? Math.hypot(peer.x-pilot.x,peer.y-pilot.y,peer.z-pilot.z) : Infinity;
    const berth=pilot?.docked || peer?.docked;
    const ready=peer && (berth ? pilot.docked && peer.docked && pilot.portId===peer.portId : range<=80 && pilot.speed<30 && peer.speed<30);
    sourceMenu.disabled=receiveMenu.disabled=busy;
    const myFee=offer?.custodyFees?.[pilot?.id]??0,otherFee=offer?.custodyFees?.[isSender?offer?.to:offer?.from]??0;
    setText(custodyNote,'Cargo stays aboard. Bonded Storage works in flight. Custody fee: you '+myFee+' cr · partner '+otherFee+' cr. Ship → Bonded costs the recipient 1 cr per outfit; Bonded → Bonded is free.');
    const partner=isSender?offer?.recipient:offer?.sender;
    const meeting=offer?.rendezvous;
    const instruction=remote?'Meet in the same system. Each pilot controls their own jump.':berth?'Dock at the same berth or both launch to meet in space.':'Both approvals engage rendezvous. Steering or taking damage breaks off the approach.';
    route.hidden=!(physical && remote && peerSystem);
    setText(approve,physical && !ready?'Approve & rendezvous':'Approve current offer');
    flightStatus.hidden=!meeting && performance.now()>=receiptUntil;
    if(meeting)setText(flightStatus,meeting==='flying' && Number.isFinite(range)?'Meeting '+partner+' · '+Math.round(range)+' m · '+(range<=80?'braking':'closing'):'Trade with '+partner+' · '+instruction);
    dialog.dataset.tradePending=String(busy);
    trigger.hidden=!active;
    banner.hidden=!invite||!pilot?.docked;
    flightHail=undefined;
    if(invite){
      if(pilot.docked){
        const parent=document.getElementById('flightComms')?.open ? document.getElementById('flightComms') : document.body;
        if(banner.parentNode!==parent)parent.prepend(banner);
        if(inviteActions.parentNode!==banner)banner.append(inviteActions);
        setText(banner.querySelector('span'),isSender?'Waiting for '+offer.recipient+' to accept your trade hail.':offer.sender+' requests a trade.');
      }else{
        flightHail={id:'trade:'+offer.id,source:'trade',speaker:partner,text:isSender?'Awaiting reply to your trade hail.':'Requests a trade.',
          channel:'direct',controls:inviteActions,silent:isSender,needsReply:!isSender};
      }
      acceptInvite.hidden=isSender;declineInvite.textContent=isSender?'Withdraw hail':'Decline';
      acceptInvite.disabled=declineInvite.disabled=busy;
    }
    editor.hidden=!active || !!merchant;
    q('.trade-review').hidden=!active;
    q('.trade-help').hidden=!active;
    manifest.hidden=!merchant;
    setText(q('#playerTradeTitle'),merchant?'Merchant trade':'Player trade');
    setText(q('.trade-help'),merchant?'Cargo transfer is available within 650 m at 50 m/s or slower.':
      physical ? (ready?'In transfer range. Both approvals complete the exchange.':instruction) : 'Credits can transfer between systems once both pilots approve.');
    if(merchant){
      const held=merchant.id==='pressure-seals'?pilot.account.crates:pilot.account.commodityCargo?.[merchant.id] || 0;
      setText(manifest.querySelector('h3'),offer.recipient+' · '+merchant.name);
      setText(manifest.querySelector('p'),merchant.stock+' aboard · '+merchant.funds+' cr available · Your hold: '+held+' · Your credits: '+pilot.account.credits+' cr.');
      const n=quantity.valueAsNumber,valid=Number.isSafeInteger(n) && n>0;
      const buy=q('[data-quote=buy]'),sell=q('[data-quote=sell]');
      setText(buy,'Review purchase · '+merchant.ask+' cr per crate');setText(sell,'Review sale · '+merchant.bid+' cr per crate');
      const buyLimit=n>merchant.stock?'The merchant has too few crates.':n*merchant.ask>pilot.account.credits?'You need more credits to buy this quantity.':n*merchant.hold>pilot.cargoCapacity-occupiedHold(pilot.account)?'Your hold has too little free space.':'';
      const sellLimit=n>held?'You have too few crates to sell.':n*merchant.bid>merchant.funds?'The merchant has too few credits to buy this quantity.':merchant.stock+n>merchant.capacity?'The merchant has too little free hold space.':'';
      buy.disabled=busy || !valid || !!buyLimit;
      sell.disabled=busy || !valid || !!sellLimit;
      setText(q('.trade-limits'),!valid?'Enter a positive whole number of crates.':[buyLimit,sellLimit].filter(Boolean).join(' '));
    }
    formFields.disabled=busy;
    publish.textContent='Update credits and cargo';
    publish.disabled=busy || !active;
    const changed=!merchant && [...quantityInputs].some(([id,input])=>input.valueAsNumber!==(ownOffer()[id]??ownOffer().commodities?.[id]??0));
    publish.hidden=active && !changed;
    cancel.hidden=approve.hidden=!active;
    cancel.disabled=busy;
    approve.disabled=busy || changed || approved || !active || !(hasValue(offer.give) || hasValue(offer.ask));
    setText(notice,pilot?.account?.exchangeReceipt || '');
    setText(q('.trade-revision'),merchant?'Review the two transfers before approving.':active?'Offer '+offer.revision+' · Both pilots must approve. Changes clear both approvals.':'');
    ownPanel('Your offer',{...ownOffer(),items:stock().items.filter(i=>selected.has(i.id))},approved,active,pilot);
    peerPanel(active?(isSender?offer.recipient:offer.sender)+' offers':'Partner’s offer',active?(isSender?offer.ask:offer.give):empty,active && !!offer.approvals?.[isSender?offer.to:offer.from],active,pilot);
    for(const button of dialog.querySelectorAll('[data-trade-move]'))button.disabled=busy;
  }
  function moveItem(id,add){
    const item=stock().items.find(item=>item.id===id);
    if(offer?.kind!=='player' || pending || !item || selected.has(id)===add)return;
    if(offer && !editor.reportValidity())return;
    if(add)selected.add(id);else selected.delete(id);
    renderEditor(true);render();
    if(offer)editor.requestSubmit();
  }
  editor.oninput=render;
  inputs.addEventListener('change',()=>{if(!publish.hidden && !publish.disabled)publish.focus();});
  sourceMenu.onchange=()=>{renderEditor(true);render();};
  receiveMenu.onchange=()=>{if(offer?.kind==='player'&&!pending)editor.requestSubmit();};
  bondedStorage?.subscribe(()=>{if(offer?.kind==='player'){renderEditor(true);render();}});
  function openDesk(){
    if(!offer)return;
    if(offer.kind==='invitation'){(offer.from===pilot.id?declineInvite:acceptInvite).focus();return;}
    suspendFlight();
    bondedStorage?.requestTrade?.();
    document.getElementById('flightComms')?.close();
    if(!dialog.open)dialog.showModal();
  }
  trigger.onclick=openDesk;
  const [acceptInvite,declineInvite]=banner.querySelectorAll('button');
  function respondToInvite(accept){
    if(offer?.kind!=='invitation')return;
    submit(offer.from===pilot.id?'cancel':accept?'accept-invite':'decline-invite',{id:offer.id,revision:offer.revision});
  }
  acceptInvite.onclick=()=>respondToInvite(true);declineInvite.onclick=()=>respondToInvite(false);
  quantity.oninput=render;
  for(const button of manifest.querySelectorAll('[data-quote]')){
    button.onclick=()=>submit('quote-'+button.dataset.quote,{id:offer.id,revision:offer.revision,quantity:quantity.valueAsNumber});
  }
  cancel.onclick=()=>submit('cancel',{id:offer.id,revision:offer.revision});
  approve.onclick=()=>submit('approve',{id:offer.id,revision:offer.revision});
  editor.onsubmit=event=>{
    event.preventDefault();
    if(offer?.kind!=='player' || !editor.reportValidity())return;
    const available=stock().items,give={commodities:{},itemRefs:[...selected].map(id=>({id,source:available.find(item=>item.id===id)?.tradeSource??'ship'}))};
    for(const [id,input] of quantityInputs) {
      const commodity=input.dataset.commodity==='true';
      if(!commodity || input.valueAsNumber>0)(commodity ? give.commodities : give)[id]=input.valueAsNumber;
    }
    submit('revise',{id:offer.id,revision:offer.revision,give,receiveTo:receiveMenu.value});
  };
  return {
    open:openDesk,respondToInvite,flightHail:()=>flightHail,
    update(state,nextPilot) {
      pilot=nextPilot;
      if(dialog.open&&bondedStorage?.tradeView?.()?.revision!==pilot.account?.bondedSummary?.revision&&requestedBankRevision!==pilot.account?.bondedSummary?.revision){requestedBankRevision=pilot.account?.bondedSummary?.revision;bondedStorage?.requestTrade?.();}
      seq=Math.max(seq,pilot.account?.tradeSeq || 0);
      const next=state.exchange;
      const partnerId=next?.from===pilot.id?next?.to:next?.from;
      peer=state.pilots?.find(p=>p.id===partnerId);
      peerSystem=state.party?.find(p=>p.id===partnerId)?.systemId;
      remote=!peer && !!partnerId;
      const startFlight=next?.rendezvous==='flying' && offer?.rendezvous!=='flying';
      if(offer?.kind==='player' && (!next || (offer.rendezvous && !next.rendezvous))){
        receiptUntil=performance.now()+6000;
        setText(flightStatus,pilot.account.exchangeReceipt);
      }
      const isNew=offer?.id!==next?.id;
      if(isNew && next?.kind==='invitation' && next.to===pilot.id && pilot.docked)incomingHail?.();
      const entering=next && next.kind!=='invitation' && (isNew || offer?.kind==='invitation');
      const acknowledged=pending && (pilot.account?.tradeSeq || 0)>=pending.seq;
      if(acknowledged)pending=undefined;
      offer=next;
      if(isNew||acknowledged)receiveMenu.value=offer?.receiveTo?.[pilot.id]??'ship';
      if(entering)quantity.value='1';
      if(isNew || acknowledged || stateKey(stock())!==stockKey)renderEditor(!isNew && !acknowledged);
      render();
      if(entering)openDesk();
      if(startFlight && dialog.open){dialog.close();document.getElementById('space')?.focus();}

    },
    close() {
      if(dialog.open)dialog.close();
      trigger.hidden=true;
      flightStatus.hidden=true;receiptUntil=0;
      banner.hidden=true;
      pilot=offer=pending=stockKey=flightHail=undefined;
      selected.clear();
      seq=0;
    },
  };
}
