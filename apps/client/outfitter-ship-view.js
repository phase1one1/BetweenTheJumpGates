// Outfitter ship view: top-down hull image with clickable slot squares, an
// internal-systems row and two mass bars. Class-scoped markup only (no header,
// small, strong, p, h4, aside) because flight.css styles those tags globally.
import frames from './mount-art/frames.json' with {type:'json'};
import equipment from '../../packages/sim/flight-equipment.json' with {type:'json'};
import {installedItem} from '../../packages/sim/loot-items.mjs';
import {inventoryDisplayName} from '../../packages/sim/catalog-presentation.mjs';
import catalog from '../../packages/sim/outfit-catalog.json' with {type:'json'};
import {hullImageUrl,mountRole,slotIcon} from './loadout-map.js';
import {internalLabel,massBar,shipViewSlots} from './ship-view-layout.mjs';
import {mountLabel} from './mount-labels.mjs';
import {slotFitCheck} from './outfitter-slot-actions.mjs';
import {addGlobalListener,sweepGlobalListeners} from './global-listeners.mjs';
import anchorTable from './mount-art/internal-anchors.json' with {type:'json'};
import {placeInternals} from './ship-view-anchors.mjs';
import {mountGuides} from './ship-view-guides.js';
import {cardModel} from './outfit-card-model.mjs';
import {renderOutfitCard} from './outfit-card.js';
import {auxiliaryReactorSlot} from '../../packages/sim/systems-stock.mjs';
import './outfitter-ship-view.css';

const SVG='http://www.w3.org/2000/svg';

const make=(parent,tag,className,text)=>{
  const element=document.createElement(tag);
  if(className)element.className=className;
  if(text!==undefined)element.textContent=text;
  parent?.append(element);
  return element;
};
const kb=new Intl.NumberFormat('en-US',{maximumFractionDigits:1});

function slotKind(mount) {
  if(mount.offset||mount.retrofit)return 'gun'; // one universal weapon mount
  return mount.id==='auxiliary'?'aux':'internal';
}

// Describe what is fitted at a mount, using the same data the pilot loadout map uses.
function fitted(fit,pilot,mount) {
  const item=fit.installed.find(entry=>entry.mountId===mount.id);
  if(!item)return undefined;
  const binding=pilot.account.hardwareMounts?.[mount.id];
  return {id:item.id,mount:mount.id,name:item.name,design:equipment.outfits[item.id],
    instance:binding && pilot.account.items?.find(entry=>entry.id===binding.itemId)};
}

function drawSlot(parent,{mount,item,label,caption,pressed,tipEdge,onClick,className='',offer=false,card}) {
  const button=make(parent,'button',('ship-slot '+className).trim());
  button.type='button';
  button.dataset.kind=offer?'offer':slotKind(mount);
  if(mount.group)button.dataset.group=mount.group;
  if(mount.retrofit)button.dataset.retrofit='true';
  if(offer)button.dataset.retrofitSlot='true';else button.dataset.mountSlot=mount.id;
  if(!offer)button.setAttribute('aria-pressed',String(pressed));
  button.dataset.edge=tipEdge;
  // A weapon hardpoint with nothing in it (its weapon was unfitted) says what to do about it.
  const detail=item?item.name:offer?'Add a hardpoint':mount.offset?'Empty · fit a weapon':mount.id===auxiliaryReactorSlot?'Empty · 50% of an upgrade’s output bonus':'Empty';
  if(!item&&!offer&&(mount.offset||mount.id===auxiliaryReactorSlot))button.dataset.empty='true';
  button.setAttribute('aria-label',label+' · '+detail);
  const frame=make(button,'span','ship-slot-frame');
  if(offer)frame.textContent='+';
  else if(item)frame.append(slotIcon(item));
  if(caption)make(button,'span','ship-slot-caption',caption);
  if(item&&card)button.dataset.card='installed';
  else{
    const tip=make(button,'span','ship-tip');tip.setAttribute('aria-hidden','true');
    make(tip,'span','ship-tip-title',label);
    make(tip,'span','ship-tip-detail',detail);
  }
  button.onclick=onClick;
  return button;
}

export function shipView(parent,{fit,pilot,selection,storage,retrofit,onSlot,onRetrofitToggle,onDrop,retrofitOpen}) {
  const root=make(parent,'div','ship-view');
  const heading=make(root,'div','ship-view-heading');
  make(heading,'div','ship-view-name',fit.hull.name);
  make(heading,'span','ship-bow','Bow');
  const frame=frames[fit.hullId];
  const layout=shipViewSlots(fit.hull,frame,retrofit?.option);
  // The stage is the square the slots are placed in. Wide: internal slots sit around the hull with leader
  // lines to anchors on it. Narrow (phone): the internal slots drop below the hull as the old grid.
  const stage=make(root,'div','ship-stage');
  const setLayout=width=>stage.toggleAttribute('data-wide',width>=20*parseFloat(getComputedStyle(document.documentElement).fontSize||16));
  // The desk moves the finished ship column into its sidebar synchronously. Measure once there before paint,
  // so a rebuilt wide diagram never starts out with the slots below the hull.
  queueMicrotask(()=>{
    if(!stage.isConnected)return;
    setLayout(stage.getBoundingClientRect().width);
    if(typeof ResizeObserver!=='function')return;
    // Defer later writes so they cannot feed back into ResizeObserver's delivery loop.
    let frame=0,width;
    const observer=new ResizeObserver(([entry])=>{
      if(!stage.isConnected){observer.disconnect();return;}
      width=entry.contentRect.width;
      if(frame)return;
      frame=requestAnimationFrame(()=>{
        frame=0;
        if(!stage.isConnected){observer.disconnect();return;}
        setLayout(width);
      });
    });
    observer.observe(stage);
  });
  const hull=make(stage,'div','ship-hull');
  hull.toggleAttribute('data-battery',layout.weapons.length>=8);
  hull.setAttribute('role','group');hull.setAttribute('aria-label','Weapon hardpoints, bow up');
  const image=make(hull,'img','ship-hull-image');
  image.alt='';image.src=hullImageUrl(fit.hullId);image.width=image.height=720;image.draggable=false;
  const leaders=document.createElementNS(SVG,'svg');
  leaders.setAttribute('class','ship-leaders');leaders.setAttribute('viewBox','0 0 100 100');leaders.setAttribute('preserveAspectRatio','none');leaders.setAttribute('aria-hidden','true');
  hull.append(leaders);
  // The hover card: the same stat card the detail panes use, for what is installed in the slot.
  const pop=make(root,'div','oc-pop');pop.hidden=true;pop.id='ship-slot-card';pop.setAttribute('role','tooltip');
  const installedCard=item=>{
    const base=item.instance?{...item.instance}:{id:item.id,outfitId:item.id,name:item.name};
    return {model:cardModel(base,{fit,pilot,mountId:item.mount,installed:true}),icon:item};
  };
  let popFor;
  function placeCard(button){
    const rect=button.getBoundingClientRect(),box=pop.getBoundingClientRect(),margin=8;
    let top=rect.top-box.height-margin;
    if(top<margin)top=rect.bottom+margin;
    if(top+box.height>innerHeight-margin)top=Math.max(margin,innerHeight-box.height-margin);
    const left=Math.min(Math.max(margin,rect.left+rect.width/2-box.width/2),Math.max(margin,innerWidth-box.width-margin));
    pop.style.top=Math.round(top)+'px';pop.style.left=Math.round(left)+'px';
  }
  function showCard(button,build){
    const built=build();if(!built)return;
    pop.replaceChildren();pop.dataset.grade=built.model.grade;
    renderOutfitCard(pop,built.model,{art:()=>slotIcon(built.icon),about:false});
    pop.hidden=false;placeCard(button);popFor=button;button.setAttribute('aria-describedby',pop.id);
  }
  function hideCard(button){
    if(button&&popFor!==button)return;
    pop.hidden=true;popFor?.removeAttribute('aria-describedby');popFor=undefined;
  }
  function wireCard(button,build){
    button.addEventListener('pointerenter',event=>{if(event.pointerType!=='touch')showCard(button,build);});
    button.addEventListener('pointerleave',()=>hideCard(button));
    button.addEventListener('focus',()=>{if(button.matches(':focus-visible'))showCard(button,build);});
    button.addEventListener('blur',()=>hideCard(button));
    button.addEventListener('keydown',event=>{if(event.key==='Escape')hideCard(button);});
  }
  const slots=[];
  let retrofitButton;
  for(const entry of layout.weapons) {
    const {mount}=entry,item=entry.offer?undefined:fitted(fit,pilot,mount);
    // Every weapon mount takes every weapon: no mount type or size is shown (owner 2026-11-27).
    const label=mountLabel(mount)+' · Weapon mount';
    const button=drawSlot(hull,{mount,item,label,pressed:selection.mountFilter===mount.id,offer:entry.offer,card:item&&(()=>installedCard(item)),
      tipEdge:entry.x<30?'start':entry.x>70?'end':'middle',
      onClick:entry.offer?()=>onRetrofitToggle():()=>onSlot(mount.id)});
    button.style.left=entry.x+'%';button.style.top=entry.y+'%';
    if(entry.offer){
      button.dataset.mountOffer=mount.id;
      button.setAttribute('aria-expanded',String(Boolean(retrofitOpen)));
      button.setAttribute('aria-controls','outfitter-retrofit-offer');
      retrofitButton=button;
    }
    if(!entry.offer)slots.push(button);
    if(item)wireCard(button,()=>installedCard(item));
  }
  const internals=make(stage,'div','ship-internals');
  internals.setAttribute('role','group');internals.setAttribute('aria-label','Internal systems');
  const auxMount={id:'auxiliary',socket:'auxiliary',size:1};
  const internalMounts=[...layout.internals,auxMount];
  const placement=placeInternals({table:anchorTable,hullId:fit.hullId,frame,ids:internalMounts.map(mount=>mount.id)});
  const showGuide=mountGuides(leaders,[...layout.weapons,...placement]);
  const aux=installedItem(pilot);
  for(const [index,mount] of internalMounts.entries()) {
    const isAux=mount.id==='auxiliary',spot=placement[index];
    const internalItem=isAux?undefined:fitted(fit,pilot,mount);
    const button=drawSlot(internals,isAux?{mount,card:aux&&(()=>({model:cardModel(aux,{fit,pilot,installed:true}),icon:{id:aux.template,design:catalog[aux.template],instance:aux,name:inventoryDisplayName(aux)}})),
      item:aux&&{id:aux.template,mount:'auxiliary',name:inventoryDisplayName(aux),design:catalog[aux.template],instance:aux},
      label:'Auxiliary interface · stored component',caption:'Auxiliary',pressed:selection.mountFilter==='auxiliary',tipEdge:spot.side==='left'?'start':'end',onClick:()=>onSlot('auxiliary')}:
      {mount,item:internalItem,card:internalItem&&(()=>installedCard(internalItem)),label:mountRole(mount.id)+(mount.id===auxiliaryReactorSlot?'':' · size '+mount.size),
      caption:internalLabel(mount.id),pressed:selection.mountFilter===mount.id,tipEdge:spot.side==='left'?'start':'end',onClick:()=>onSlot(mount.id)});
    button.style.setProperty('--sx',spot.x+'%');button.style.setProperty('--sy',spot.y+'%');
    slots.push(button);
    if(isAux&&aux)wireCard(button,()=>({model:cardModel(aux,{fit,pilot,installed:true}),icon:{id:aux.template,design:catalog[aux.template],instance:aux,name:inventoryDisplayName(aux)}}));
    else if(internalItem)wireCard(button,()=>installedCard(internalItem));
  }
  showGuide(selection.mountFilter);
  // One fixed caption line under the diagram names the hovered or focused slot, so no tooltip can cover a slot box.
  const caption=make(null,'div','ship-caption');caption.setAttribute('role','status');
  stage.after(caption);
  for(const slot of stage.querySelectorAll('.ship-slot')){
    const say=()=>{
      caption.textContent=slot.getAttribute('aria-label')??'';
      showGuide(slot.dataset.mountSlot??slot.dataset.mountOffer);
    };
    const reset=()=>{caption.textContent='';showGuide(selection.mountFilter);};
    slot.addEventListener('pointerenter',say);slot.addEventListener('focus',say);
    slot.addEventListener('pointerleave',reset);slot.addEventListener('blur',reset);
  }
  const clear=make(root,'button','ship-clear','Show all equipment');
  clear.type='button';clear.setAttribute('aria-pressed',String(!selection.mountFilter));
  clear.onclick=()=>onSlot(undefined);
  if(retrofit){
    const toggle=make(root,'button','ship-retrofit-toggle',retrofit.summary);
    toggle.type='button';toggle.setAttribute('aria-expanded',String(Boolean(retrofitOpen)));toggle.setAttribute('aria-controls','outfitter-retrofit-offer');
    toggle.onclick=()=>onRetrofitToggle();
    retrofit.toggle=toggle;
  }
  // Drag from the Ship locker: highlight compatible slots, refuse the rest with a visible reason.
  const note=make(hull,'span','ship-drop-note');note.setAttribute('role','status');note.hidden=true;
  let dragItem,checks=new Map(),noteTimer,noteOwner;
  const say=(text,sticky,owner)=>{noteOwner=owner;clearTimeout(noteTimer);note.textContent=text;note.hidden=!text;if(text&&!sticky)noteTimer=setTimeout(()=>{note.hidden=true;},4500);};
  const droppable=[...slots,...(retrofitButton?[retrofitButton]:[])];
  const slotKey=button=>button.dataset.mountSlot??'retrofit-offer';
  function endDrag(){dragItem=undefined;checks.clear();for(const slot of droppable)delete slot.dataset.drop;root.removeAttribute('data-dragging');}
  function onLockerDrag(event) {
    if(!root.isConnected)return;
    if(!event.detail.active){endDrag();return;}
    dragItem=event.detail.item;root.dataset.dragging='true';
    for(const slot of droppable){
      const result=slot===retrofitButton?{ok:false,reason:'This hardpoint is not installed yet. Open the retrofit offer to buy it first.'}:slotFitCheck(fit,pilot,dragItem,slot.dataset.mountSlot);
      checks.set(slotKey(slot),result);slot.dataset.drop=result.ok?'ok':'no';
    }
  }
  sweepGlobalListeners(); // the previous redraw's window/document listeners keep its whole DOM alive until removed
  addGlobalListener(document,'b5-locker-drag',onLockerDrag,undefined,()=>root.isConnected);
  const onScroll=()=>{if(root.isConnected)hideCard();};
  addGlobalListener(window,'scroll',onScroll,{capture:true,passive:true},()=>root.isConnected);
  for(const slot of droppable){
    const check=()=>checks.get(slotKey(slot));
    slot.addEventListener('dragenter',event=>{const result=check();if(!result)return;event.preventDefault();say(result.ok?'':slot.getAttribute('aria-label').split(' · ')[0]+': '+result.reason,true,slot);});
    slot.addEventListener('dragover',event=>{const result=check();if(!result)return;event.preventDefault();event.dataTransfer.dropEffect=result.ok?'move':'none';});
    // dragenter/dragleave also fire for child nodes; count them so the note survives moving over the icon.
    let depth=0;
    slot.addEventListener('dragenter',()=>{depth++;});
    slot.addEventListener('dragleave',()=>{depth=Math.max(0,depth-1);if(!depth&&noteOwner===slot)say('',true);});
    slot.addEventListener('drop',()=>{depth=0;});
    slot.addEventListener('drop',event=>{
      event.preventDefault();const result=check(),item=dragItem;
      if(!result||!item)return;
      if(!result.ok){say(slot.getAttribute('aria-label').split(' · ')[0]+': '+result.reason);endDrag();return;}
      say('');endDrag();onDrop?.(item.id,slot.dataset.mountSlot);
    });
  }
  const bars=make(root,'div','ship-bars');
  for(const [name,used,capacity] of [['Fitting',fit.massKg,fit.hull.outfitMassKg],['Locker',storage.usedKg,storage.capacityKg]]) {
    const {percent,over}=massBar(used,capacity);
    const bar=make(bars,'div','ship-bar');bar.dataset.bar=name.toLowerCase();if(over)bar.dataset.over='true';
    make(bar,'span','ship-bar-label',name+' '+kb.format(used)+' / '+kb.format(capacity)+' kg'+(over?' · over':''));
    const track=make(bar,'span','ship-bar-track');track.setAttribute('role','img');
    track.setAttribute('aria-label',name+' mass '+kb.format(used)+' of '+kb.format(capacity)+' kilograms');
    make(track,'span','ship-bar-fill').style.width=percent+'%';
  }
  const holdBar=make(bars,'div','ship-bar');holdBar.dataset.bar='hold';
  make(holdBar,'span','ship-bar-label','Cargo hold '+fit.hull.cargoCrates+' units'+(fit.hull.convertedHoldUnits?' · '+fit.hull.convertedHoldUnits+' converted':''));
  return {
    root,retrofitButton,
    setFilter(id) {
      clear.setAttribute('aria-pressed',String(!id));
      for(const slot of slots)slot.setAttribute('aria-pressed',String(slot.dataset.mountSlot===id));
      showGuide(id);
    },
    setRetrofitOpen(open) {
      retrofitButton?.setAttribute('aria-expanded',String(open));
      retrofit?.toggle?.setAttribute('aria-expanded',String(open));
    },
  };
}
