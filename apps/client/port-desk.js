import {stateKey} from './state-key.js';
import {pressHeld} from './press-hold.mjs';import {portDeskParts} from './port-key.mjs';import {noteRedraw as watchRedraw} from './redraw-watch.js';import {lootDesk} from './loot-desk.js';
import {occupiedHold} from '../../packages/sim/cargo.mjs';
import {unionQuote} from '../../packages/sim/faction-benefits.mjs';
import {portById,warrantFine} from '../../packages/sim/port-services.mjs';
import {shipShopDesk} from './ship-shop.js';
import {outfitterWorkspace} from './outfitter.js';
import {stocked,testHangar} from '../../packages/sim/ship-shop.mjs';
import {captureMarketFocus,marketDesk,restoreMarketFocus} from './market-desk.js';
import {crewReserve} from '../../packages/sim/market-plan.mjs';
import {activeTrade,tradeRequestRows} from './trade-request-panel.mjs';
import {renderTradeRequestPanel} from './trade-request-ui.js';
import {warMarketLine} from './influence-chart.mjs';
import {currentAccess,usableZoneIds} from './access-list.mjs';
import {currentPsi,feeMultiplier,denialNotice} from './psi-gauge.mjs';
import {zoneCommodityQuotes} from '../../packages/sim/consequences.mjs';
import {equipmentSourceGuide,shippingContainerDesk} from './shipping-containers.js';
import {regionalVaults} from '../../packages/sim/regional-vaults.mjs';
import {createContainerDialog} from './shipping-container-reveal.js';
import {createContainerOpening} from './container-opening.mjs';
import {closeSocialVenue,renderSocialVenue} from './social-venue.js';
import {venueOffers,venueCast} from './venue-offers.mjs';
import {layoutVenue} from './venue-slots.mjs';
import {createPortReceipt} from './port-receipt.mjs';
import {createAmmoRun} from './ammo-order.mjs';
import {fineButton} from './outfitter-service-row.js';
import {needsBuilding,rebuildDesk} from './rebuild-desk.js';
import './port.css';
const socialArt=import.meta.glob('./social/*.jpg',{eager:true,query:'?url',import:'default'});
// v2 social art (docs/plans/social-art-plan.md): empty backgrounds and cut-out portraits, keyed by artId and portrait id.
const v2Backgrounds=new Map(Object.entries(import.meta.glob('./social/v2/backgrounds/*.jpg',{eager:true,query:'?url',import:'default'})).map(([path,url])=>[path.slice(path.lastIndexOf('/')+1,-4),url]));
const v2Portraits=new Map(Object.entries(import.meta.glob('./social/v2/portraits/*.webp',{eager:true,query:'?url',import:'default'})).map(([path,url])=>[path.slice(path.lastIndexOf('/')+1,-5),url]));

const portName=id=>portById.get(id)?.name ?? id;
// `missionVenue` comes from the mission UI: {model(), dismissed:Set, renderOffer(root,row)}. Offers are given in the bar by the
// people there (E4); no service tab lists missions.
export function createPortDesk(sendOrder,missionVenue,openBondedStorage,bondedStorage,sendTradeRequest,playContainerCue) {
  const nav=document.querySelector('#portServices'), desk=document.querySelector('#serviceDesk');
  const receipt=document.querySelector('#receipt');
  const notice=createPortReceipt();
  const containerOpening=createContainerOpening();
  let visibleReceipt='';
  const portScreen=document.querySelector('#port'),accountRoot=document.querySelector('#portAccount');
  let venueSeen=new Set(), venuePort, currentPort, pilot, mission, selected, state, lastKey, directoryKey, orderId=0, access;
  const outfitterSelections=new Map();
  const containerSelections=new Map();
  const containerService=()=>selected==='market'||selected==='outfitter';
  const containerSelectionKey=()=>currentPort?.id+'|'+selected;
  const shipyardSelections=new Map();
  const scrollPositions=new Map();
  const scroller=document.querySelector('#portScroll');
  const containerDialog=createContainerDialog(containerOpening,{
    playCue:playContainerCue,
    restoreFocus(view){
      if(!containerService()||currentPort?.id!==view.portId||!pilot?.docked||document.querySelector('dialog:modal'))return;
      const focus=view.archive?'receipt':'review-'+view.receipt.containerId;
      const section=desk.querySelector('.shipping-containers');
      const target=section?.querySelector(`[data-container-focus="${CSS.escape(focus)}"]:not(:disabled)`)??section?.querySelector('summary,button:not(:disabled)');
      target?.focus({preventScroll:true});
    },
  });
  function updateContainerDialog(){
    const selection=containerSelections.get(containerSelectionKey());
    const sequence=pilot.account?.lastContainer?.sequence;
    if(selection&&selection.containerCompare?.sequence!==sequence)selection.containerCompare={sequence};
    containerDialog.update(pilot,selection?.containerCompare,selected);
  }
  let pressedButton,lastAction;
  desk.addEventListener('click',event=>{
    pressedButton=event.target.closest('button');

  },true);
  desk.addEventListener('click',()=>{pressedButton=undefined;});
  // A form's own submit follows its button's click.
  desk.addEventListener('submit',event=>{pressedButton=event.submitter??undefined;},true);
  desk.addEventListener('submit',()=>{pressedButton=undefined;});
  function send(order){
    if(pressedButton)lastAction={id:order.id,port:currentPort.id,section:selected,label:pressedButton.textContent,slot:pressedButton.closest('[data-result-anchor]')?.dataset.resultAnchor};
    sendOrder(order);
  }
  const submit=fields=>{
    const id=++orderId;
    send({id,...fields});
    return id;
  };
  // The port's own answer to the last button, so the storage status does not say it again beside it.
  let answered;
  const ammoRun=createAmmoRun(submit),ammo={start:plan=>ammoRun.start(plan,pilot),waiting:()=>ammoRun.waiting(pilot),stuck:()=>ammoRun.stuck(pilot),answer:()=>answered?.text};
  function renderContainers(parent,warrantControl,options){
    const key=containerSelectionKey();
    if(!containerSelections.has(key))containerSelections.set(key,{});
    shippingContainerDesk(parent,pilot,submit,containerSelections.get(key),warrantControl,containerOpening,()=>{
      if(containerOpening.review(pilot))updateContainerDialog();
    },options);
  }
  // Psi Corps (P6): a docked-port notice when docking at Earth-held ports is denied, naming the safe harbours that remain, with a
  // button to pay the fine at a safe harbour. Text only; hidden when there is no denial.
  const psiNotice=document.createElement('p');psiNotice.id='psiNotice';psiNotice.setAttribute('role','status');psiNotice.hidden=true;
  const psiFineButton=document.createElement('button');psiFineButton.type='button';psiFineButton.id='psiFine';psiFineButton.hidden=true;
  psiFineButton.onclick=()=>submit({action:'settlePsiFine'});
  receipt.after(psiNotice,psiFineButton);
  function services(port) {
    if (state.emptyPort)return [];// an abandoned port (apart-flight.mjs): only the scene that waits here
    const svc=port.services;
    const entries=needsBuilding(port.id,state.groundLook)?[['rebuild','Rebuilding','What the city needs']]:[],news=['news','News feed','Port and regional wire'];
    if (state.tradeRestricted)return [...(state.testMode?[['shipyard','Shipyard','Test hulls'],['outfitter','Outfitter','Test equipment']]:[]),news];
    if (svc.bar) entries.push(['bar',svc.bar.name,'Social area']);
    if (stocked(svc.hangar,'shipyard')) entries.push(['shipyard','Shipyard','Hull sales & fleet']);
    if (stocked(svc.hangar,'outfitter')) entries.push(['outfitter','Outfitter',svc.hangar.name]);
    if (svc.market) entries.push(['market','Trading post',svc.market.name]);
    if (svc.missions&&!state.campaignReplay?.active) entries.push(['missions','Contracts terminal',svc.missions.name]);
    return [...entries,news];
  }
  // The tab row: every scene that waits here (or was just answered) first, then the port's services. Scenes come from dock-scene.js.
  let scenes=[],directoryEntries=[];
  const isScene=key=>!!key?.startsWith('scene:');
  function drawTabs(){
    const focused=nav.contains(document.activeElement)?document.activeElement.dataset.service:undefined;
    nav.replaceChildren(...[...scenes.map(scene=>[scene.id,scene.label,scene.waiting?'Waiting for your answer':'Your answer',scene]),...directoryEntries].map(([key,title,subtitle,scene])=>{
      const b=document.createElement('button');b.type='button';b.dataset.service=key;b.title=title+' · '+subtitle;
      const label=document.createElement('strong'),caption=document.createElement('small');
      label.textContent=title;caption.textContent=subtitle;b.append(label,caption);
      if(scene?.waiting)b.classList.add('waiting');
      b.setAttribute('aria-pressed',String(key===selected));
      b.onclick=()=>select(key);
      return b;
    }));
    if(focused)nav.querySelector('[data-service="'+CSS.escape(focused)+'"]')?.focus({preventScroll:true});
    captionBar();
  }
  // The bar tab says when someone there has an offer for this pilot; it never says what.
  function captionBar(){
    const tab=nav.querySelector('[data-service="bar"]');if(!tab)return;
    const wanted=!state.campaignReplay?.active&&venueOffers(missionVenue.model(),missionVenue.dismissed).rows.length>0;
    const caption=tab.querySelector('small'),says=wanted?'Someone wants a word':'Social area';
    if(caption.textContent===says)return;
    tab.classList.toggle('wants-word',wanted);caption.textContent=says;tab.title=tab.querySelector('strong').textContent+' · '+says;
  }
  function select(key){
    if(selected===key)return;
    scrollPositions.set(selected,scroller.scrollTop);
    closeSocialVenue(desk);
    containerOpening.finish();
    selected=key;containerDialog.close();render();scroller.scrollTop=scrollPositions.get(key) ?? 0;
  }
  // A new scene opens its own tab. One that is gone hands over to the next scene, or to the news.
  function setScenes(tabs){
    const known=new Map(scenes.map(scene=>[scene.id,scene.scene]));
    scenes=tabs;
    if(!directoryKey)return;
    drawTabs();
    const fresh=tabs.find(tab=>known.get(tab.id)!==tab.scene);
    if(fresh)select(fresh.id);
    else if(isScene(selected)&&!tabs.some(tab=>tab.id===selected))select(tabs[0]?.id??(state.emptyPort?'empty':'news'));
  }
  function line(tag,text,parent=desk) {
    const el=document.createElement(tag);el.textContent=text;parent.append(el);return el;
  }
  function accountLines(account,occupied) {
    return [
      account.credits+' cr on account · '+occupied+' / '+pilot.cargoCapacity+' hold units used',
      ...(account.pendingLoot || []).map(delivery=>delivery.title+' · sealed delivery awaiting landing at '+(portById.get(delivery.destination)?.name || delivery.destination)),
    ];
  }
  function warrantControl(button) {
    const fine=warrantFine(pilot.account,currentPort.systemId);
    if (!fine || state.testMode) return;
    button.disabled=true;
    const notice=document.createElement('div');notice.className='warrant-warning';
    notice.textContent='Blocked by local warrant.';
    button.after(notice);
  }
  // Redraw watch: the desk only redraws when its key changes. Every redraw is reported to the churn watchdog (redraw-watch.js,
  // diag-watchdog.js), which records a churn line when it redraws more than 5 times a second; name the parts that moved so the log shows which.
  let lastParts;
  const partNames=['receipt','account','training ranks','loadoutId','armor','hull','shield','ammo','mountAmmo','choice','landingNews','rareConsignment','marketStock','marketPrices','warEconomy','psi','missionStock','missionSystem','missionYear','socialArt','zoneIds','market','contact outfit stock','container purchase status','standing','market intelligence'];
  function noteRedraw(parts){
    const keys=parts.map(part=>stateKey(part)),moved=lastParts?partNames.filter((_,i)=>keys[i]!==lastParts[i]):[];
    lastParts=keys;watchRedraw('port-desk:'+selected,moved.join(','));
  }
  function render() {
    if(selected!=='outfitter')desk.classList.remove('outfitter-skill-preview');
    const activeElement=document.activeElement;
    const marketFocus=captureMarketFocus(activeElement);
    const containerFocus=activeElement?.dataset.containerFocus;
    const tabFocus=activeElement?.closest('.outfitter-source-tabs [role="tab"]');
    const tileFocus=activeElement?.closest('.eq-tile');
    const inspectorFocus=activeElement?.closest('.eq-inspector [data-action]');
    const inspector=activeElement?.closest('.eq-inspector');
    const retrofitFocus=activeElement?.closest('.outfitter-retrofit [data-action]');
    const serviceFocus=activeElement?.closest('.service-fits [data-action],.service-fits-toggle');
    const rowFocus=activeElement?.closest('.service-row [data-action],.ship-reload'),slotFocus=activeElement?.closest('[data-mount-slot]');
    const liveFocus=tabFocus?{kind:'tab',panel:tabFocus.getAttribute('aria-controls')}:
      tileFocus?{kind:'tile',source:tileFocus.closest('[data-source]')?.dataset.source,itemId:tileFocus.dataset.itemId}:
      inspectorFocus?{kind:'inspector',source:inspector?.closest('[data-source]')?.dataset.source,itemId:inspector?.dataset.itemId,action:inspectorFocus.dataset.action}:
      retrofitFocus?{kind:'retrofit',action:retrofitFocus.dataset.action}:
      serviceFocus?{kind:'service',action:serviceFocus.dataset.action,fitId:serviceFocus.dataset.fitId}:
      rowFocus?{kind:'row',action:rowFocus.dataset.action}:slotFocus?{kind:'slot',slot:slotFocus.dataset.mountSlot}:undefined;
    const restoreFocus=liveFocus||(selected==='outfitter'?outfitterSelections.get(currentPort?.id)?.focused:undefined);
    for(const b of nav.children) {
      b.setAttribute('aria-pressed',String(b.dataset.service===selected));
    }
    accountRoot.replaceChildren();
    for(const text of accountLines(pilot.account,occupiedHold(pilot.account)))line('small',text,accountRoot);
    missionVenue.selectScene(selected);
    if(isScene(selected)){
      // The scene draws itself in #missionDock (dock-scene.js); the desk only makes room.
      portScreen.dataset.view='scene';desk.replaceChildren();receipt.textContent=visibleReceipt;
      return;
    }
    if(state.emptyPort){portScreen.dataset.view='empty';desk.replaceChildren();receipt.textContent=visibleReceipt;return;}
    const svc=currentPort.services[selected] || currentPort.services.hangar, a=pilot.account;
    if (selected==='bar') {
      if (portScreen.dataset.view!==selected) {
        desk.replaceChildren();
        line('h3',svc.name);
      }
      portScreen.dataset.view=selected;
      const model=missionVenue.model();
      const cast=venueCast(svc.venue,model,venueSeen),offers=venueOffers(state.campaignReplay?.active?null:model,missionVenue.dismissed);
      // v2 art when the venue has a background (and no per-arrival custom plate); otherwise today's plate and markers.
      const stage=state.socialArt?{v2:false}:layoutVenue({artId:svc.venue?.artId,cast,year:state.missionSystem?.year||2258,backgrounds:v2Backgrounds,portraits:v2Portraits,
        offerNames:[...offers.wantsWord.keys(),...(offers.approach?[offers.approach.resident]:[])]});
      renderSocialVenue(desk,svc.venue,{
        art:state.socialArt || socialArt['./social/'+svc.venue?.artId+'.jpg'],
        stage,cast,
        offers,
        renderOffer:missionVenue.renderOffer,
        word:model?.venue?.word,wordOrder:missionVenue.wordOrder,plot:missionVenue.plot,
        hearTopic:missionVenue.hearTopic,converse:missionVenue.converse,openConversation:missionVenue.openConversation,closeConversation:missionVenue.closeConversation,renderConversation:missionVenue.renderConversation,aboutCompact:missionVenue.aboutCompact,
        dismiss:id=>{missionVenue.dismissed.add(id);lastKey=undefined;render();},
      });
      receipt.textContent=visibleReceipt;
      return;
    }
    portScreen.dataset.view=selected;
    desk.replaceChildren();
    const occupied=occupiedHold(a);
    if(selected==='news') {
      line('h3','Port wire');
      line('small',state.systemName+' edition · '+(state.missionSystem?.year || 2258));
      for (const item of state.landingNews || []) {
        const card=document.createElement('section');card.className='wireStory';
        for (const [tag,text] of [['small',item.source],['h4',item.headline],['p',item.body]]) {
          const el=document.createElement(tag);el.textContent=text;card.append(el);
        }
        desk.append(card);
      }
    } else if(!['market','outfitter','rebuild'].includes(selected))line('h3',selected==='shipyard'?'Shipyard':svc.name);
    if(selected==='rebuild'){if(needsBuilding(currentPort.id,state.groundLook))rebuildDesk(desk,currentPort.id,state.groundLook,pilot,submit);}
    else if(selected==='missions') {
      missionVenue.renderDesk(desk);
    } else if(selected==='market') {
      // Docked player trade: the only entry point. Lists captains in this system; the server validates every request.
      // The server only fills container orders where an outfitter is stocked, so only offer them there.
      const hooks={};
      if(sendTradeRequest&&!state.testMode)hooks.tradePanel=parent=>renderTradeRequestPanel(parent,tradeRequestRows(state,pilot,state.tradeRequest,portName),state.tradeRequest?.notice,sendTradeRequest,activeTrade(state,pilot));
      if(stocked(currentPort.services.hangar,'outfitter'))hooks.containers=(parent,{reserve})=>renderContainers(parent,warrantControl,{reserve});
      marketDesk(desk,currentPort,pilot,submit,state.marketStock,state.marketPrices,zoneCommodityQuotes(currentPort.id,usableZoneIds(access,currentPort.systemId)),warMarketLine(state.warEconomy?.[currentPort.systemId]),state,hooks);
    } else if(selected==='shipyard') {
      if(!shipyardSelections.has(currentPort.id))shipyardSelections.set(currentPort.id,{});
      // An order waiting to be used comes before the ships for sale.
      lootDesk(desk,pilot,svc,selected,(action,itemId,mountId,hullId)=>submit({action,itemId,...(mountId && {mountId}),...(hullId && {hullId})}),warrantControl);
      shipShopDesk(desk,pilot,svc,selected,submit,shipyardSelections.get(currentPort.id),warrantControl,state.commercialTerms,state.fleetDelivery);
    } else if(selected==='outfitter') {
      if(!outfitterSelections.has(currentPort.id))outfitterSelections.set(currentPort.id,{});
      outfitterWorkspace(desk,currentPort,pilot,submit,outfitterSelections.get(currentPort.id),warrantControl,state.testMode ? undefined : state.rareConsignments??state.rareConsignment,bondedStorage,
        {ammo,replay:!!state.campaignReplay?.active,terms:state.commercialTerms});
      renderContainers(desk,warrantControl,{regional:true,reserve:crewReserve(pilot,1).reserve});
      if(!containerSelections.has(containerSelectionKey()))containerSelections.set(containerSelectionKey(),{});
      equipmentSourceGuide(desk,containerSelections.get(containerSelectionKey()));
    }
    const layout=document.createElement('div');
    layout.className='social-layout port-desk-layout';
    const scene=document.createElement('div');
    scene.className='port-desk-scene';
    if(selected==='market')layout.classList.add('market-layout-wide');
    scene.setAttribute('aria-hidden','true');
    const panel=document.createElement('div');
    panel.className='port-desk-panel';
    // The terminal renderer's children move into this panel; keep their spacing styles with them.
    if(selected==='missions')panel.classList.add('mission-system-content');
    desk.classList.remove('mission-system-content');
    panel.append(...desk.childNodes);
    if(selected==='outfitter'){
      // The ship and its services take the whole left column.
      const sidebar=document.createElement('aside');sidebar.className='outfitter-services';
      sidebar.append(panel.querySelector('.outfitter-fitted'));layout.classList.add('outfitter-layout');
      layout.append(sidebar,panel);
    }else if(selected==='shipyard'){
      const sidebar=document.createElement('aside');
      sidebar.className='outfitter-services';
      sidebar.append(scene);
      line('strong',a.credits.toLocaleString()+' cr available',sidebar).className='shop-balance';
      const actions=line('div','',sidebar);
      actions.className='hangar-service-actions';
      if(openBondedStorage){const bank=line('button','Bonded Storage · '+(a.bondedSummary?.count??0)+' outfits',actions);bank.type='button';bank.onclick=()=>openBondedStorage();}
      fineButton(actions,{account:a,systemId:currentPort.systemId,send:submit});
      layout.append(sidebar,panel);
    }else if(selected==='market')layout.append(panel);
    else layout.append(scene,panel);
    desk.append(layout);
    if(containerFocus&&containerService()&&!document.querySelector('dialog:modal')){
      const section=desk.querySelector('.shipping-containers');
      const target=section?.querySelector(`[data-container-focus="${CSS.escape(containerFocus)}"]:not(:disabled)`)||
        section?.querySelector('[data-container-focus="transaction"]')||section?.querySelector('summary,button:not(:disabled)');
      target?.focus({preventScroll:true});
    }
    const mayRestoreFocus=!containerFocus&&(!!liveFocus||desk.contains(activeElement)||activeElement===document.body)&&!document.querySelector('dialog:modal');
    if(restoreFocus&&selected==='outfitter'&&mayRestoreFocus){
      const target=restoreFocus.kind==='tab'?desk.querySelector('.outfitter-source-tabs [aria-controls="'+CSS.escape(restoreFocus.panel)+'"]'):
        restoreFocus.kind==='slot'?desk.querySelector('[data-mount-slot="'+CSS.escape(restoreFocus.slot)+'"]'):
        restoreFocus.kind==='row'?desk.querySelector(':is(.service-row,.ship-hull)>[data-action="'+CSS.escape(restoreFocus.action)+'"]:not(:disabled)')??desk.querySelector('.service-row button:not(:disabled)'):
        // The slot list keeps the focus on its selected row, which may have changed with the part.
        restoreFocus.kind==='tile'&&restoreFocus.source!=='slot'?desk.querySelector('[data-source="'+CSS.escape(restoreFocus.source)+'"] .eq-tile[data-item-id="'+CSS.escape(restoreFocus.itemId)+'"]'):
        restoreFocus.kind==='service'?desk.querySelector('.service-fits [data-action="'+CSS.escape(restoreFocus.action)+'"]'+(restoreFocus.fitId?'[data-fit-id="'+CSS.escape(restoreFocus.fitId)+'"]':''))||desk.querySelector('.service-fits-toggle'):
        restoreFocus.kind==='inspector'?desk.querySelector('[data-source="'+CSS.escape(restoreFocus.source)+'"] .eq-inspector[data-item-id="'+CSS.escape(restoreFocus.itemId)+'"] [data-action="'+CSS.escape(restoreFocus.action)+'"]:not(:disabled)'):
        restoreFocus.kind==='retrofit'&&desk.querySelector('.outfitter-retrofit [data-action="'+CSS.escape(restoreFocus.action)+'"]')||restoreFocus.kind==='retrofit'&&desk.querySelector('.outfitter-retrofit button');
      (target||desk.querySelector('[data-source="slot"] .eq-tile[aria-pressed="true"]')||desk.querySelector('.outfitter-source-tabs [aria-selected="true"]'))?.focus({preventScroll:true});
    }
    if(selected==='market'&&marketFocus)restoreMarketFocus(desk,marketFocus);
    let anchor;
    if(lastAction?.port===currentPort.id && lastAction.section===selected && lastAction.id===a.lastOrder){
      // An order can change or remove its own button, so a panel may keep a slot for the result. data-result-first: always use the slot.
      const slot=lastAction.slot?desk.querySelector('[data-result-slot="'+CSS.escape(lastAction.slot)+'"]'):undefined;
      anchor=slot?.dataset.resultFirst!==undefined?slot:Array.from(desk.querySelectorAll('button')).find(button=>button.textContent===lastAction.label)??slot;
    }
    if(anchor && visibleReceipt){
      const result=document.createElement('p');
      result.className='port-action-result';result.setAttribute('role','status');result.textContent=ammoRun.said(pilot)||visibleReceipt;result.title=result.textContent;
      if(anchor.matches('[data-result-slot]')){anchor.querySelector('.port-action-result')?.remove();anchor.append(result);}else anchor.after(result);
    }
    receipt.textContent=anchor?'':visibleReceipt;
  }
  return {
    setScenes,
    claimContactLicense(endorsementId){
      if(pilot?.docked&&pilot.portId===currentPort?.id)submit({action:'claimContactLicense',endorsementId});
    },
    observe(p) {
      const source=regionalVaults.some(lot=>lot.id===containerOpening.pending?.containerId)?'outfitter':'market';
      const showing=selected===source&&currentPort?.id===p.portId&&(el=>el&&(el.open??true))(desk.querySelector('.shipping-containers'))&&
        !document.querySelector('dialog:modal');
      containerOpening.observe(p,showing);
      visibleReceipt=containerOpening.banner(notice.observe(p));
    },
    /** A port order from outside the desk (the mission result's prize); the desk counts the order ids. */
    order:submit,
    get openingItemId(){return containerOpening.acquiredItemId;},
    resetReceipt() {
      notice.reset();visibleReceipt='';receipt.textContent='';lastAction=answered=undefined;ammoRun.reset();
      containerOpening.reset();
      containerDialog.close();
      containerSelections.clear();
    },
    update(port,p,m,nextState) {
      // A redraw between press and release would swallow the click. The next state message (15 a second) draws what was held back.
      if(currentPort?.id===port.id&&pressHeld())return;
      state=nextState;
      pilot=p;mission=m;orderId=Math.max(orderId,p.account.lastOrder);
      if(lastAction&&lastAction.id===p.account.lastOrder&&answered?.id!==lastAction.id)answered={id:lastAction.id,text:p.account.receipt};
      if(state.testMode)port={...port,services:testHangar(port.services)};
      // P6: Psi Corps tier 2 or more adds 25 percent to repair and rearming at Earth-held ports. The server charges the same price
      // and replicates it as pilotPsi.fee for the berth the pilot is docked at.
      const psi=currentPsi(),psiFee=feeMultiplier(psi,port.id);
      if(psiFee>1&&port.services.hangar)port={...port,services:{...port.services,hangar:{...port.services.hangar,psiFee,...(Number.isFinite(port.services.hangar.repair)&&{repair:Math.round(port.services.hangar.repair*psiFee)})}}};
      if(!state.testMode)port={...port,services:unionQuote(port.services,p.account,port.id,state.commercialTerms)};
      const denial=denialNotice(psi);
      psiNotice.textContent=denial;psiNotice.hidden=!denial;
      psiFineButton.hidden=!(denial&&psi?.denial?.fine&&!state.testMode);
      if(!psiFineButton.hidden){psiFineButton.textContent='Pay Psi Corps fine · '+psi.denial.fine+' cr';psiFineButton.disabled=p.account.credits<psi.denial.fine;}
      if(state.missionStock && port.services.hangar)port={...port,services:{...port.services,hangar:{...port.services.hangar,missionStock:state.missionStock}}};
      // Station zones the pilot can use add outfits and goods here (faction consequences P3). The server sends pilotAccess on change only.
      access=currentAccess();
      const zoneIds=usableZoneIds(access,port.systemId);
      if(zoneIds && port.services.hangar)port={...port,services:{...port.services,hangar:{...port.services.hangar,zoneIds}}};
      const contactOutfitIds=Array.isArray(state.contactOutfitIds)?state.contactOutfitIds:[];
      if(port.services.hangar)port={...port,services:{...port.services,hangar:{...port.services.hangar,contactOutfitIds}}};
      const directory=port.id+'|'+Object.keys(port.services)+needsBuilding(port.id,state.groundLook)+'|'+!!state.tradeRestricted+'|'+!!state.testMode+'|'+JSON.stringify(state.missionStock)+'|'+JSON.stringify(zoneIds);
      currentPort=port;
      if (venuePort!==port.id) {venueSeen=new Set();venuePort=port.id;}
      if (directoryKey!==directory) {
        // New stock or zone access at the same port changes the services, not the pilot's place among them.
        const entries=services(port),stays=directoryKey?.startsWith(port.id+'|')&&[...scenes.map(scene=>scene.id),...entries.map(([key])=>key)].includes(selected);
        if(!stays){
          closeSocialVenue(desk);
          containerOpening.finish();
          containerDialog.close();
          selected=scenes[0]?.id??(entries[0]?.[0]==='rebuild'?'rebuild':'news');
          scrollPositions.clear();
          scroller.scrollTop=0;
        }
        directoryKey=directory;lastKey=undefined;directoryEntries=entries;drawTabs();
      }
      captionBar();
      const parts=portDeskParts({visibleReceipt,p,m,state,psi,zoneIds,selected});
      parts.push(contactOutfitIds,[containerOpening.failure?.text],p.account.missionStanding,state.commercialTerms,state.fleetDelivery);
      if(selected==='outfitter')parts.push(ammoRun.stuck(p));
      if(selected==='rebuild')parts.push(state.groundLook);
      if(selected==='market')parts.push(state.marketIntel?.recordVersion);
      const key=stateKey(parts);
      if (key!==lastKey) {
        const scroll=scroller.scrollTop;
        lastKey=key;render();scroller.scrollTop=scroll;
        noteRedraw(parts);
      }
      updateContainerDialog();
    },
    close() {venueSeen=new Set();venuePort=undefined;if(!currentPort)return;containerOpening.reset();closeSocialVenue(desk);currentPort=lastKey=directoryKey=undefined;containerDialog.close();delete portScreen.dataset.view;}
  };
}

