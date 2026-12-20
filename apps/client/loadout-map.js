import frames from './mount-art/frames.json' with {type:'json'};
import equipment from '../../packages/sim/flight-equipment.json' with {type:'json'};
import catalog from '../../packages/sim/outfit-catalog.json' with {type:'json'};
import {inventoryDisplayName} from '../../packages/sim/catalog-presentation.mjs';
import {mountMagazine} from '../../packages/sim/mount-controls.mjs';
import {installedItem} from '../../packages/sim/loot-items.mjs';
import {equipmentArt} from './equipment-art.js';
import {cardModel} from './outfit-card-model.mjs';
import {renderOutfitCard} from './outfit-card.js';
import {shipViewSlots} from './ship-view-layout.mjs';
import {placeInternals} from './ship-view-anchors.mjs';
import {mountGuides} from './ship-view-guides.js';
import anchors from './mount-art/internal-anchors.json' with {type:'json'};
import {auxiliaryReactorSlot} from '../../packages/sim/systems-stock.mjs';
import {mountLabel} from './mount-labels.mjs';

const views=import.meta.glob('./mount-art/*.webp',{eager:true,query:'?url',import:'default'});
export const hullImageUrl=hullId=>views['./mount-art/'+hullId+'.webp'];
const mountNames={chin:'Chin hardpoint',keel:'Keel hardpoint',flank:'Flank hardpoint',rack:'Weapon rack',
  utility:'Shield bay',systems:'Shield bay',auxiliary:'Auxiliary interface',reactor:'Reactor bay','aux-reactor':'Auxiliary reactor bay',scanner:'Scanner bay',
  marines:'Boarding compartment',hold:'Hold converter',plating:'Armor mounts',thrusters:'Maneuvering thrusters',drive:'Drive bay',adapter:'Bridge adapter','mage-utility':'Technomage interface'};
// Internal bays keep their names; every other id (weapon mounts, retrofit positions) comes from the one label table.
export const mountRole=id=>mountNames[id]??(/^retrofit-/.test(id)?mountLabel({id,retrofit:true}):mountLabel(id));
function add(parent,tag,content){
  const el=document.createElement(tag);if(content!==undefined)el.textContent=content;parent.append(el);return el;
}
export function slotIcon(slot){
  const base=catalog[slot.instance?.baseOutfitId??slot.design?.baseOutfitId??slot.id]??slot.design;
  return equipmentArt(slot.id,base?.category,{base,variant:slot.design,rarity:slot.instance?.rarity,eliteId:slot.instance?.eliteId,
    modifiedId:slot.instance?.namedId || (slot.design?.tier==='Unique' && slot.id)});
}
export function showLoadoutMap(parent,fit,pilot,selection){
  const mounts=add(parent,'section');mounts.className='pilot-mounts';
  const heading=add(mounts,'div');heading.className='mount-heading';
  add(heading,'h3',fit.name);
  add(heading,'span','↑ Bow').className='mount-bow';
  const body=add(mounts,'div');body.className='mount-layout';
  const figure=add(body,'figure');figure.className='mount-plan';
  const hull=add(figure,'img');hull.className='mount-hull';hull.alt='Top view of '+fit.hull.name+', bow up';
  hull.src=hullImageUrl(fit.hullId);hull.width=hull.height=720;
  const overlay=document.createElementNS('http://www.w3.org/2000/svg','svg');
  overlay.setAttribute('viewBox','0 0 100 100');overlay.setAttribute('aria-hidden','true');figure.append(overlay);
  const inspector=add(body,'div');inspector.className='mount-inspector';inspector.id='mountInspector';inspector.setAttribute('aria-live','polite');
  const account=pilot.account,items=account.items??[];
  const slots=fit.installed.map(item=>{
    const binding=account.hardwareMounts?.[item.mountId];
    return {id:item.id,mount:item.mountId,name:item.name,design:equipment.outfits[item.id],
      instance:binding && items.find(i=>i.id===binding.itemId)};
  });
  for(const m of fit.hull.mounts){
    if((m.offset||m.id===auxiliaryReactorSlot)&&!slots.some(s=>s.mount===m.id))
      slots.push({mount:m.id,empty:true,name:m.offset?'Empty weapon mount':'Empty auxiliary reactor bay',design:m});
  }
  const aux=installedItem(pilot);
  if(aux)slots.push({id:aux.template,mount:'auxiliary',name:inventoryDisplayName(aux),design:catalog[aux.template],instance:aux});
  const frame=frames[fit.hullId],layout=shipViewSlots(fit.hull,frame);
  const internal=placeInternals({table:anchors,hullId:fit.hullId,frame,ids:[...layout.internals.map(mount=>mount.id),'auxiliary']});
  const positions=new Map([...layout.weapons,...internal].map(entry=>[entry.id,entry]));
  const showGuide=mountGuides(overlay,slots.map(slot=>positions.get(slot.mount)));
  const buttons=[];
  function select(slot){
    selection.mount=slot.mount;
    showGuide(slot.mount);
    for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.mount===slot.mount));
    inspector.replaceChildren();
    add(inspector,'small',mountRole(slot.mount));
    if(slot.empty){
      add(inspector,'h4',slot.name);
      add(inspector,'p',slot.mount===auxiliaryReactorSlot?'Fit a reactor upgrade at an outfitter.':'Fit a weapon at an outfitter.');
      return;
    }
    // The Outfitter's own card for what is installed, with the same fit and pilot, so both screens show the same numbers (owner 2026-12-05).
    const base=slot.instance?{...slot.instance}:{id:slot.id,outfitId:slot.id,name:slot.name};
    const model=cardModel(base,{fit,pilot,mountId:slot.mount,installed:true});
    if(model)renderOutfitCard(add(inspector,'div'),model,{art:()=>slotIcon(slot)}).root.classList.add('mount-card');
    else add(inspector,'h4',slot.name);
    const weapon=fit.weaponGroups.secondary.find(w=>w.mountId===slot.mount);
    if(weapon?.ammo)add(inspector,'p','Magazine · '+mountMagazine(pilot,fit,weapon)+' / '+weapon.rounds);
  }
  for(const slot of slots){
    const point=positions.get(slot.mount);
    const b=add(figure,'button');b.type='button';b.dataset.mount=slot.mount;
    b.className='mount-slot';b.style.left=point.x+'%';b.style.top=point.y+'%';
    b.title=slot.name+' · '+mountRole(slot.mount);b.setAttribute('aria-label',b.title);b.setAttribute('aria-controls',inspector.id);
    if(slot.empty)b.textContent='+';else b.append(slotIcon(slot));b.onclick=()=>select(slot);buttons.push(b);
    b.addEventListener('pointerenter',()=>showGuide(slot.mount));
    b.addEventListener('pointerleave',()=>showGuide(selection.mount));
    b.addEventListener('focus',()=>showGuide(slot.mount));
    b.addEventListener('blur',()=>showGuide(selection.mount));
  }
  select(slots.find(s=>s.mount===selection.mount)??slots[0]);
  if(!aux)add(mounts,'p','Auxiliary interface empty.').className='mount-empty';
}
