// The ammunition row of one fitted weapon or nav beacon launcher: its name, how many are loaded, and the buttons to fill it.
// Shown on the fitted part's card and in the Dealer's Ammunition category.
import {beaconQuote,rearmQuote} from '../../packages/sim/port-services.mjs';
import {beaconAmmoId} from '../../packages/sim/hyperspace-beacons.mjs';
import {fillPlan} from './ammo-order.mjs';
import {mountName} from './outfit-mount-picker.js';

const numeric=value=>new Intl.NumberFormat('en-US',{maximumFractionDigits:1}).format(value);
const make=(parent,tag,text,className)=>{
  const element=document.createElement(tag);
  if(text!==undefined)element.textContent=text;
  if(className)element.className=className;
  parent.append(element);
  return element;
};

/** Appends the row for this slot. Nothing for a part that uses no ammunition. `ammo` is the desk's run: {start(plan),waiting()}.
 *  `labelMount` names the mount, for a list of several weapons that use the same rounds. */
export function ammunitionRow(parent,{pilot,hangar,send,fit,warrantControl,ammo,replay},slotId,labelMount=false){
  const plan=fillPlan(pilot,hangar,slotId,{fit,replay});
  if(!plan)return;
  const row=make(parent,'div',undefined,'ammo-row'),top=make(row,'div',undefined,'ammo-row-top'),busy=ammo.waiting();
  row.dataset.mount=slotId;
  make(top,'b',plan.name+'s'+(labelMount?' · '+mountName(slotId):''));
  make(top,'span',numeric(plan.loaded)+' / '+numeric(plan.max)+' loaded');
  const bar=make(row,'div',undefined,'ammo-row-bar');bar.setAttribute('aria-hidden','true');
  make(bar,'i').style.width=Math.min(100,plan.loaded/plan.max*100)+'%';
  const note=make(row,'span',plan.note,'ammo-row-note');
  if(plan.stored)make(row,'span',numeric(plan.stored)+' stored beyond the launcher’s capacity','ammo-row-note');
  if(!plan.label)return row;
  const buttons=make(row,'div',undefined,'ammo-row-buttons');
  const fill=make(buttons,'button',plan.label,'go');fill.type='button';fill.dataset.action='fill-ammo';
  fill.disabled=busy||!!plan.reason;if(plan.reason)fill.title=plan.reason;
  fill.onclick=event=>{if(event.detail<2&&ammo.start(plan))for(const button of row.querySelectorAll('button'))button.disabled=true;};
  if(plan.most&&(plan.needed>1||plan.fromReserve)){
    const some=make(buttons,'button','Buy some…');some.type='button';some.dataset.action='buy-some';some.disabled=busy;
    some.onclick=()=>{some.hidden=true;quantityBox(row,plan,{pilot,hangar,send,warrantControl,busy});};
    warrantBlock(some,warrantControl,false);
  }
  warrantBlock(fill,warrantControl,true);
  return row;

  // A warrant blocks both buttons; its notice is one line under them.
  function warrantBlock(button,control,notice){
    control(button);
    const line=button.nextElementSibling;
    if(!line?.classList.contains('warrant-warning'))return;
    if(notice){line.remove();note.textContent=line.textContent;note.dataset.warn='true';}else line.remove();
  }
}

// The quantity box for a pilot who wants fewer rounds than Fill buys. It never touches the reserve.
function quantityBox(row,plan,{pilot,hangar,send,warrantControl,busy}){
  const form=make(row,'form',undefined,'ammo-order'),label=make(form,'label','Rounds to buy'),quantity=make(label,'input');
  quantity.type='number';quantity.min='1';quantity.max=String(plan.most);quantity.step='1';quantity.value=plan.most;
  const buy=make(form,'button');buy.type='submit';buy.dataset.action='buy-ammo';
  warrantControl(buy);
  const blocked=busy||buy.disabled,beacons=plan.ammoId===beaconAmmoId;
  const quote=()=>{
    const wanted=quantity.validity.valid&&quantity.value?quantity.valueAsNumber:undefined;
    const result=wanted&&(beacons?beaconQuote(pilot,hangar,wanted):rearmQuote(pilot,hangar,wanted,plan.slotId));
    buy.textContent=result?'Buy '+result.quantity+' · '+numeric(result.price)+' cr':'Buy';
    buy.disabled=blocked||!result||pilot.account.credits<result.price;
    return result;
  };
  quantity.oninput=quote;
  form.onsubmit=event=>{
    event.preventDefault();
    const result=quote();
    if(result&&!buy.disabled)send(beacons?{action:'buyBeacons',quantity:result.quantity}:{action:'rearm',quantity:result.quantity,mountId:plan.slotId});
  };
  quote();quantity.focus({preventScroll:true});quantity.select();
}
