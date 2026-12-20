import catalog from '../../packages/sim/outfit-catalog.json' with {type:'json'};
import {inventoryDisplayName} from '../../packages/sim/catalog-presentation.mjs';
import {chooseOutfitMount} from './outfit-mount-picker.js';
import {rarityLabel} from './rarity-label.mjs';
import {stocked} from '../../packages/sim/ship-shop.mjs';
import {describePilotFit,getFittingOutfit,outfitStock,replacementPreview,shipSales} from '../../packages/sim/flight-content.mjs';
import {eligibleSale} from '../../packages/sim/faction-duty.mjs';
import {occupiedHold} from '../../packages/sim/cargo.mjs';
import {hardwareInstalled} from '../../packages/sim/hardware-inventory.mjs';
import {cardModel} from './outfit-card-model.mjs';
import {renderOutfitCard} from './outfit-card.js';
import {equipmentArt} from './equipment-art.js';
import {outfitCategory} from './outfitter.js';

const effects = {
  focus: {label:'weapon damage', describe:stat=>'Increases primary and secondary weapon damage by '+stat+'%.'},
  regulator: {label:'energy economy', describe:stat=>'Reduces the capacitor energy spent per shot by '+stat+'%.'},
  screen: {label:'shield recharge', describe:stat=>'Increases shield recharge rate by '+stat+'% while shields are recharging.'},
  capacitor: {label:'capacitor recharge', describe:stat=>'Increases weapon capacitor recharge rate by '+stat+'%.'},
  'drive-speed':{label:'maximum speed',describe:stat=>'Raises powered top speed by '+stat+'%.'},
  'plunder-chance':{label:'boarding chance',describe:stat=>'Adds '+stat+' percentage points when you lead a boarding attempt, up to 95% including hatch scans.'},
};

function line(parent,tag,text) {
  const element=document.createElement(tag);
  element.textContent=text;
  parent.append(element);
  return element;
}

function effectLabel(item) {
  const definition=catalog[item.template];
  return item.statLabel || definition?.statLabel || effects[definition?.effect || item.template]?.label || 'component effect';
}
function effectValue(item) {
  return item.stat+statUnit(item)+' '+effectLabel(item);
}

function statUnit(item) {
  return item.statUnit ?? catalog[item.template]?.statUnit ?? (item.template==='plunder-chance'?' pts':'%');
}

export function inventoryArtwork(item) {
  if(!item)return;
  if(item.category==='certificate'){
    if(!['swift','gantry','lantern'].includes(item.template))return;
    const art=document.createElement('img');
    art.className='equipment-illustration';art.alt='';
    art.src=new URL(`./shipyard-art/${item.template}.webp`,import.meta.url).href;
    return art;
  }
  const base=outfitStock.find(entry=>entry.id===item.baseOutfitId);
  const variant=outfitStock.find(entry=>entry.id===item.outfitId) || getFittingOutfit(item.outfitId);
  return equipmentArt(item.baseOutfitId || item.template,base?outfitCategory(base):item.category,{
    // Items defined outside the catalog (factory parts, hull weapons, mage tools, adapters) carry their own art on the composed outfit.
    base:base || catalog[item.template] || getFittingOutfit(item.baseOutfitId || item.outfitId),variant,rarity:item.rarity,eliteId:item.eliteId,
    modifiedId:item.namedId || (item.rarity==='Unique'?(item.baseOutfitId?item.baseOutfitId+'_u':(item.outfitId || item.name)):undefined),
  });
}

// The stat card for a stored item or auxiliary (spec "Stat card"). ctx: {pilot,fit,mountId,testMode,keep}; with a pilot the card
// compares against the pilot's ship. fitted is the pilot's installed auxiliary (or the item itself when it is installed).
export function inspectItem(card,item,fitted,ctx={}) {
  if(!ctx.keep)card.replaceChildren();
  if(!item)return;
  const rarity=item.namedId?'Unique':item.rarity || 'Regular';
  card.dataset.rarity=rarity.toLowerCase();
  if(item.category==='certificate'){
    const header=line(card,'div','');
    header.className='loot-card-heading';
    const art=inventoryArtwork(item);
    if(art)header.append(art);
    const identity=line(header,'div','');
    line(identity,'p',rarityLabel(rarity)+' warrant').className='loot-card-rarity';
    line(identity,'h4',inventoryDisplayName(item));
    line(card,'p','Redeem this delivery warrant at a compatible shipyard.');
    return;
  }
  const installed=fitted?.id===item.id;
  const model=cardModel(item,{fit:ctx.fit,pilot:ctx.pilot,mountId:ctx.mountId,testMode:ctx.testMode,installed,fittedAux:installed?undefined:fitted});
  if(!model){line(card,'p',inventoryDisplayName(item)??item.name??'Unknown item');return;}
  renderOutfitCard(card,model,{art:()=>inventoryArtwork(item),foot:false});
}

// Evaluate offers against the viewing pilot's ship, even when the item belongs to a peer. Returns the mount chosen.
// options.preferred names a mount to start on; options.redraw runs when the pilot picks another.
export function inspectForPilot(card,item,pilot,options={}) {
  const account=pilot?.account;
  const auxiliary=account?.items?.find(entry=>entry.id===account.installedItemId);
  const fit=account&&pilot.loadoutId?describePilotFit(pilot):undefined;
  let chosen;
  const pick=id=>options.redraw?options.redraw(id):draw(id);
  function draw(preferred) {
    card.replaceChildren();
    chosen=item?.outfitId&&fit&&item.category!=='certificate'?chooseOutfitMount(card,fit,item.outfitId,preferred,pick):undefined;
    inspectItem(card,item,auxiliary,{keep:true,pilot,fit,mountId:chosen});
    if(account&&item&&item.category!=='certificate'&&!item.outfitId&&!auxiliary)line(card,'p','Your auxiliary interface is empty.').className='loot-card-comparison';
  }
  draw(options.preferred);
  return chosen;
}

export function lootDesk(desk,pilot,hangar,section,act,warrantControl=()=>{}) {
  const a=pilot.account;
  const warrants=section==='shipyard';
  const items=(a.items || []).filter(item=>{
    if(!warrants) return ['weapon','outfit'].includes(item.category);
    const sale=shipSales.find(s=>s.hullId===item.template);
    return item.category==='certificate' && sale && stocked(hangar,'shipyard',sale.hullId) && eligibleSale(pilot,sale);
  });
  if(!items.length)return;
  const title=line(desk,'strong',warrants?'Delivery warrants':'Recovered equipment');
  const select=document.createElement('select');select.setAttribute('aria-label',title.textContent);
  const active=item=>item.outfitId ? Object.values(a.hardwareMounts ?? {}).some(binding=>binding.itemId===item.id) : a.installedItemId===item.id;
  const parked=item=>item.outfitId && !active(item) && hardwareInstalled(a,item.id);
  for (const item of items) {
    const detail=warrants?'ship delivery':Number.isFinite(item.stat)?effectValue(item):'outfit';
    select.add(new Option((item.namedId?'Unique':rarityLabel(item.rarity))+' '+inventoryDisplayName(item)+' · '+detail+
      (active(item)?' · installed':parked(item)?' · fitted on a parked ship':''),item.id));
  }
  const fitted=warrants?undefined:items.find(active);
  const fittedAuxiliary=warrants?undefined:items.find(item=>!item.outfitId && active(item));
  if(fitted)select.value=fitted.id;
  desk.append(select);
  const card=warrants?null:line(desk,'section','');
  if(card)card.className='loot-card';
  const b=document.createElement('button');b.type='button';
  function update(preferredMount){
    if(b.nextElementSibling?.classList.contains("warrant-warning"))b.nextElementSibling.remove();
    const item=items.find(i=>i.id===select.value);
    if(!item)return;
    if(warrants) {
      const sale=shipSales.find(s=>s.hullId===item.template);
      b.textContent='Redeem warrant and exchange active hull';
      b.disabled=sale.hullId===pilot.hullId || occupiedHold(a)>describePilotFit(pilot,sale.loadoutId).hull.cargoCrates;
      b.onclick=()=>act('redeemCertificate',item.id);
    } else {
      const mounted=active(item);
      const requiresCompact=!hangar?.testMode && item.permit && a.patrons?.compact!==item.permit;
      const fit=describePilotFit(pilot);
      card.replaceChildren();
      const mountId=!mounted && item.outfitId ? chooseOutfitMount(card,fit,item.outfitId,preferredMount,update) : undefined;
      inspectItem(card,item,mounted?item:fittedAuxiliary,{keep:true,pilot,fit,mountId,testMode:hangar?.testMode});
      const preview=!mounted && item.outfitId && replacementPreview(fit,item.outfitId,true,mountId);
      const cannotFit=parked(item)?'Switch to the fitted ship to store this component.':
        requiresCompact?'Installation requires the corresponding patron compact.':
          preview && !preview.fit ? preview.limits.join(' ') || 'Equivalent equipment is already installed.' : null;
      const canFit=!cannotFit;
      // A mass problem is the card's own red line; the other refusals are listed here.
      if(!canFit && !mounted && !(preview && !preview.fit && preview.projected && preview.limits.every(reason=>/^Mass exceeds/.test(reason))))line(card,'p',cannotFit).className='fit-warning';
      b.disabled=!canFit && !mounted;
      b.textContent=mounted?'Remove and store component':item.outfitId?'Install component':'Install in auxiliary interface';
      b.onclick=()=>act(mounted?'storeItem':'fitItem',item.id,mountId);
    }
    if(warrants || !active(item) || item.template==="hardware")warrantControl(b);
  }
  desk.append(b);select.onchange=()=>update();update();
}





