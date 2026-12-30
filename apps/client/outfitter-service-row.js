// The ship's buttons in the Outfitter. Reload all sits in the top right corner of the ship diagram; under the diagram are
// Repair, + Weapon mount, and Pay local fine when there is one. The Shipyard uses the fine button too.
import {needsRepair,repairPrice} from '../../packages/sim/repair-price.mjs';
import {warrantFine} from '../../packages/sim/port-services.mjs';
import {restockPlan} from './ammo-order.mjs';
import {mountName} from './outfit-mount-picker.js';
import {supplierStanding} from './vendor-terms.mjs';

const numeric=value=>new Intl.NumberFormat('en-US',{maximumFractionDigits:1}).format(value);
const missing=(price,credits)=>price>credits?'You need '+numeric(price-credits)+' cr more':'';

// A button with a quiet second line. `reason` blocks it and takes the place of the caption.
function serviceButton(row,{action,label,caption='',reason='',detail='',go=false,onClick}){
  const button=document.createElement('button'),small=document.createElement('span');
  button.type='button';button.dataset.action=action;button.className='service-button'+(go?' go':'');
  button.append(label,small);small.className='service-caption';small.textContent=reason||caption;
  button.disabled=!!reason;
  if(detail){button.title=detail;button.setAttribute('aria-label',label+'. '+(reason?reason+'. ':'')+detail);}
  button.onclick=onClick;row.append(button);
  return button;
}

// Test mode only lifts the warrant's purchase block; the fine can still be paid (owner 2026-11-28).
export function fineButton(row,{account,systemId,send}){
  const fine=warrantFine(account,systemId);
  if(fine)serviceButton(row,{action:'pay-fine',label:'Pay local fine · '+numeric(fine)+' cr',caption:'Clears the warrant here',reason:missing(fine,account.credits),onClick:()=>send({action:'settleWarrant'})});
}

/** Reload all, drawn into the ship diagram; nothing when no magazine or launcher needs loading. Its answer shows in the service line. */
export function reloadButton(parent,{pilot,currentPort,fit,ammo,replay}){
  const hangar=currentPort.services.hangar,plan=restockPlan(pilot,hangar,{fit,replay,slotName:mountName});
  if(!plan)return;
  const reason=!hangar.testMode&&warrantFine(pilot.account,currentPort.systemId)>0?'Blocked by local warrant':plan.reason;
  const button=document.createElement('button'),price=document.createElement('span');
  button.type='button';button.className='ship-reload';button.dataset.action='restock-all';button.dataset.resultAnchor='services';
  price.textContent=plan.priceText;button.append('Reload all',price);
  button.disabled=!!reason||ammo.waiting();
  if(reason)button.dataset.blocked='';
  button.title=(reason?reason+'. ':'')+plan.list;
  button.setAttribute('aria-label','Reload all, '+plan.priceText+'. '+button.title);
  button.onclick=event=>{if(event.detail<2&&ammo.start(plan))button.disabled=true;};
  parent.append(button);
  return button;
}

/** `retrofit`: {label,caption,title} of the weapon mount offer, or nothing on a hull without one. Returns {retrofitToggle}. */
export function serviceRow(parent,{pilot,currentPort,send,terms,retrofit,retrofitOpen,onRetrofitToggle}){
  const {account}=pilot,hangar=currentPort.services.hangar,box=document.createElement('div'),row=document.createElement('div');
  box.className='service-box';box.dataset.resultAnchor='services';row.className='service-row';box.append(row);
  if(Number.isFinite(hangar.repair)&&needsRepair(pilot)){
    const price=repairPrice(pilot,hangar.repair),union=hangar.unionDiscount;
    serviceButton(row,{action:'repair',label:'Repair ship · '+numeric(price)+' cr',reason:missing(price,account.credits),go:true,
      caption:union?Math.abs(union)+'% '+(union>0?'discount':'surcharge')+' included':'Hull, armor and shields',
      detail:'Restores hull, armor and shields to full strength.'+(union?' '+(terms?supplierStanding(terms):'Civilian standing')+'.':''),
      onClick:()=>send({action:'repair',quoteTotal:price})});
  }
  let retrofitToggle;
  if(retrofit){
    retrofitToggle=serviceButton(row,{action:'weapon-mount',label:retrofit.label,caption:retrofit.caption,detail:retrofit.title,onClick:onRetrofitToggle});
    retrofitToggle.classList.add('ship-retrofit-toggle');
    retrofitToggle.setAttribute('aria-expanded',String(!!retrofitOpen));retrofitToggle.setAttribute('aria-controls','outfitter-retrofit-offer');
  }
  fineButton(row,{account,systemId:currentPort.systemId,send});
  // The port's answer to these buttons. It keeps its line, so nothing moves when it appears.
  const result=document.createElement('div');result.className='service-result';result.dataset.resultSlot='services';result.dataset.resultFirst='';
  box.append(result);parent.append(box);
  return {retrofitToggle};
}
