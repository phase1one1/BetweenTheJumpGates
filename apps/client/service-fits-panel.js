// The Outfitter's "Service fits" panel: whole-ship loadouts a credential permit opens. The model is service-fits.mjs.
// Class-scoped elements only: flight.css styles bare h4, p, small and strong globally.
import {equipmentArt} from './equipment-art.js';
import {refitOrder,serviceFitOffers,serviceFitSummary} from './service-fits.mjs';
import './service-fits.css';

const make=(parent,tag,className,text)=>{
  const element=document.createElement(tag);
  if(className)element.className=className;
  if(text!==undefined)element.textContent=text;
  parent?.append(element);
  return element;
};

// `selection` is the Outfitter's per-port memory; this panel keeps its open state and last result there.
// Returns {offers,panel,toggle} or undefined when no service loadout exists for the hull (nothing is drawn).
export function serviceFitsPanel(parent,{pilot,currentPort,send,warrantControl=()=>{},selection}) {
  const hangar=currentPort.services.hangar;
  const offers=serviceFitOffers(pilot,{refitPrice:hangar?.refit,testMode:Boolean(hangar?.testMode)});
  if(!offers.length)return;
  const account=pilot.account;
  // A refit result: the first snapshot after the click carries the server receipt. Keep it, shown in this panel until the next click.
  const pending=selection.serviceFitPending;
  if(pending&&account.lastOrder>pending.afterOrder){
    selection.serviceFitResult={fitId:pending.fitId,ok:pilot.loadoutId===pending.fitId,text:account.receipt||'No reply from the berth.'};
    selection.serviceFitPending=undefined;
  }
  const toggle=make(parent,'button','service-fits-toggle',serviceFitSummary(offers));
  toggle.type='button';toggle.dataset.action='toggle-service-fits';
  toggle.setAttribute('aria-controls','outfitter-service-fits');
  const panel=make(parent,'section','service-fits');
  panel.id='outfitter-service-fits';
  const open=Boolean(selection.serviceFitsOpen);
  panel.hidden=!open;toggle.setAttribute('aria-expanded',String(open));
  toggle.onclick=()=>{
    const next=panel.hidden;
    panel.hidden=!next;selection.serviceFitsOpen=next;toggle.setAttribute('aria-expanded',String(next));
    if(next)panel.scrollIntoView({block:'nearest'});
  };
  make(panel,'h4','service-fits-title','Service fits');
  make(panel,'p','service-fits-help','Whole-ship loadouts opened by a credential permit. Installing one replaces the parts it lists; ammunition and repairs are billed separately.');
  const result=selection.serviceFitResult;
  if(result){
    const note=make(panel,'p','service-fits-result',result.text);
    note.setAttribute('role','status');note.dataset.state=result.ok?'success':'failure';
  }
  const list=make(panel,'div','service-fit-list');
  for(const offer of offers){
    const card=make(list,'div','service-fit');
    card.dataset.fitId=offer.id;
    card.dataset.state=offer.installed?'installed':offer.locked?'locked':offer.available?'available':'blocked';
    const head=make(card,'div','service-fit-head');
    make(head,'span','service-fit-name',offer.name);
    if(offer.installed)make(head,'span','service-fit-badge','Installed');
    else if(offer.locked)make(head,'span','service-fit-badge service-fit-badge-locked','Locked');
    if(offer.parts.length){
      const parts=make(card,'ul','service-fit-parts');
      for(const part of offer.parts){
        const row=make(parts,'li','service-fit-part');
        row.dataset.grade=part.grade;
        const art=equipmentArt(part.id,part.category,{base:part.outfit});
        if(art){const frame=make(row,'span','service-fit-art');frame.append(art);}
        make(row,'span','service-fit-part-name',part.title??part.name);
        make(row,'span','service-fit-part-slot',part.slot);
      }
    }
    if(offer.changes.length){
      const changes=make(card,'ul','service-fit-changes');
      changes.setAttribute('aria-label','Changes to your ship');
      for(const text of offer.changes)make(changes,'li',undefined,text);
    }
    const foot=make(card,'div','service-fit-foot');
    make(foot,'span','service-fit-price',offer.priceText);
    if(offer.locked){
      make(card,'p','service-fit-requirement',offer.requirement);
    }else if(!offer.installed){
      const install=make(foot,'button','service-fit-install','Install '+offer.name);
      install.type='button';install.dataset.action='install-service-fit';install.dataset.fitId=offer.id;
      install.disabled=!offer.available;
      warrantControl(install);

      if(offer.reason){
        const why=make(card,'p','service-fit-reason',offer.reason);why.id='service-fit-reason-'+offer.id;
        install.setAttribute('aria-describedby',why.id);
      }
      install.onclick=()=>{
        selection.serviceFitsOpen=true;
        selection.serviceFitResult=undefined;
        selection.serviceFitPending={fitId:offer.id,afterOrder:account.lastOrder};
        send(refitOrder(offer));
      };
    }
  }
  return {offers,panel,toggle};
}
