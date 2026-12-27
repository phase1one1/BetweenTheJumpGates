// A prize on the mission result: the sealed case, then the item, its grade and story line, the comparison with the pilot's ship, and what to
// do with it now. It sits inside the result card and only adds to it: the pay and everything else are shown at once, and the prize is already
// the pilot's: a line under the case says where it is (prize-place.mjs), opened or not, and fitting it is the only thing left to
// choose. The opening, skip and reduced motion are the container shop's own (container-opening.mjs, containerBay).
import {createContainerOpening} from './container-opening.mjs';
import {containerBay} from './shipping-container-reveal.js';
import {inspectForPilot,inventoryArtwork,shipFacts} from './loot-desk.js';
import {cardModel,tileModel} from './outfit-card-model.mjs';
import {rarityLabel} from './rarity-label.mjs';
import {describePilotFit,getFittingOutfit,replacementPreview} from '../../packages/sim/flight-content.mjs';
import {hardwareInstalled} from '../../packages/sim/hardware-inventory.mjs';
import {hullName,orderHulls} from '../../packages/sim/ship-orders.mjs';
import {portById} from '../../packages/sim/port-services.mjs';
import {stocked,testHangar} from '../../packages/sim/ship-shop.mjs';
import {prizePlace} from './prize-place.mjs';
import './mission-prize-reveal.css';

const line=(parent,tag,text,className)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;parent.append(node);return node;};
// "Armor capacity 60 HP, yours 22 HP": a system part beside the one fitted in the same slot.
function headline(item,pilot){
  const design=getFittingOutfit(item.outfitId),figure=design&&tileModel(item)?.figure;
  if(!figure||design.weapon)return '';
  const fitted=describePilotFit(pilot)?.fit.map(mount=>getFittingOutfit(mount.outfit)).find(part=>part?.category===design.category);
  const own=fitted&&tileModel({template:'hardware',outfitId:fitted.id,baseOutfitId:fitted.baseOutfitId??fitted.id,name:fitted.name})?.figure;
  const say=row=>row.num+(row.unit??'');
  return figure.label+' '+say(figure)+(own&&own.key===figure.key?', yours '+say(own):fitted?'':', yours none');
}

export function createPrizeReveals({getPilot,getState,portOrder,playCue}){
  let open=[];const opened=new Set();
  function mount(host,entry){
    const opening=createContainerOpening(),ship=entry.category==='certificate';
    const item=()=>getPilot()?.account?.items?.find(row=>row.id===entry.id)??{...entry.prize,id:entry.id,name:entry.name,rarity:entry.rarity,category:entry.category,acquisition:entry.prize.story};
    opening.present({item:item()});
    const root=line(host,'div',undefined,'mission-prize');
    root.dataset.phase='sealed';root.dataset.grade=ship?'rare':cardModel(item(),{showDelta:false})?.grade??'regular';
    const view={update(){},stop(){},place(){// A closed case does not say what lies in it: an order for a ship reads like any other prize until it is opened.
      const text=prizePlace(opened.has(entry.id)?entry:{...entry,category:undefined},getPilot()?.account).text;if(where.textContent!==text)where.textContent=text;}};open.push(view);
    const bay=containerBay(root,opening,{tier:entry.chapter?'vault':'priority',label:entry.chapter?'Open the chapter’s prize':'Open your prize',keyHint:'O',live:()=>root.isConnected,
      onPhase:phase=>{root.dataset.phase=phase;},onResult(){opened.add(entry.id);show(root,entry,item,ship,view);playCue?.(root.dataset.grade==='elite'?'unique':root.dataset.grade);}});
    view.stop=bay.stop;
    const where=line(root,'p',undefined,'mission-prize-where');view.place();
  }
  function show(root,entry,item,ship,view){
    const pilot=getPilot(),prize=item(),box=line(root,'div',undefined,'mission-prize-result');
    root.append(root.querySelector('.mission-prize-where'));view.place();// under the item now
    const art=inventoryArtwork(prize);if(art)box.append(art);
    line(box,'p',ship?'Order for a ship':rarityLabel(entry.rarity),'mission-prize-grade');
    const name=line(box,'h4',ship&&!prize.choice&&orderHulls(prize)[0]?hullName(orderHulls(prize)[0]):entry.name,'mission-prize-name');name.tabIndex=-1;
    if(entry.prize.story)line(box,'p',entry.prize.story,'mission-prize-story');
    let mountId;
    if(ship){
      const hull=orderHulls(prize)[0],facts=hull&&!prize.choice?shipFacts(hull,pilot):[];
      if(facts.length){const list=line(box,'ul',undefined,'mission-prize-facts');for(const row of facts)line(list,'li',row.text);}
    }else{
      const says=headline(prize,pilot);if(says)line(box,'p',says,'mission-prize-headline');
      const compare=line(box,'details',undefined,'mission-prize-compare');line(compare,'summary','Compare with your ship');
      const card=line(compare,'section',undefined,'loot-card');
      const draw=preferred=>{mountId=inspectForPilot(card,prize,getPilot(),{preferred,redraw:draw});};
      draw();
    }
    const status=line(box,'p',undefined,'mission-prize-status');status.setAttribute('role','status');
    const actions=line(box,'div',undefined,'mission-prize-actions');
    let asked,done=false;
    const settle=text=>{done=true;asked=undefined;status.textContent=text;actions.replaceChildren();};
    const button=(label,run)=>{const node=line(actions,'button',label);node.type='button';node.onclick=run;return node;};
    const ask=fields=>{asked=portOrder(fields);for(const node of actions.children)node.disabled=true;};
    const held=()=>getPilot()?.account?.items?.some(row=>row.id===entry.id);
    function choices(){
      actions.replaceChildren();
      const now=getPilot(),services=getState()?.testMode?testHangar(portById.get(now?.portId)?.services):portById.get(now?.portId)?.services,hangar=services?.hangar;
      if(!held())return;
      if(ship){
        if(now.docked&&stocked(hangar,'shipyard')&&!prize.choice)button('Berth it here',()=>ask({action:'redeemCertificate',itemId:entry.id}));
        return;
      }
      if(now.docked&&stocked(hangar,'outfitter')){
        const preview=prize.outfitId&&replacementPreview(describePilotFit(now),prize.outfitId,true,mountId);
        const fit=button('Fit it now',()=>ask({action:'fitItem',itemId:entry.id,...(mountId&&{mountId})}));
        if(preview&&!preview.fit){fit.disabled=true;status.textContent=preview.limits.join(' ')||'It does not fit this ship.';}
      }
    }
    choices();
    // The port's answer to the button, read from the account it came back on.
    let shown=held();
    view.update=()=>{
      const account=getPilot()?.account;
      if(!done&&asked===undefined&&shown!==held()){shown=held();status.textContent='';choices();}// it arrived, or left, while the card was open
      if(done||asked===undefined||!(account?.lastOrder>=asked))return;
      asked=undefined;
      if(ship?!held():hardwareInstalled(account,entry.id)||account.installedItemId===entry.id)settle(account.receipt);
      else{choices();status.textContent=account.receipt;}
    };
    name.focus({preventScroll:true});box.scrollIntoView?.({block:'nearest'});
  }
  return {mount,opened,update(){for(const view of open){view.place();view.update();}},clear(){for(const view of open)view.stop();open=[];opened.clear();}};
}
