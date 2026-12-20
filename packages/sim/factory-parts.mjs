// Factory parts: the drive, reactor and manoeuvring thrusters a hull is built with, as real catalog outfits.
//
// Every hull carries those three systems in its `drive` block of flight-equipment.json. This module generates one
// outfit per hull and slot from that block and appends it to each of the hull's factory loadouts, so a new ship
// leaves the yard with a drive, a reactor and thrusters fitted and the Outfitter can show, replace, store and
// re-fit them like any other outfit. Nothing is authored by hand: the numbers are read from the hull.
//
// Balance: the hull block already holds the factory performance and the fit evaluation multiplies it by the
// fitted drive (x1) and adds the fitted reactor (+0 W) and thrusters (+0 %), so a factory part is the identity
// element. It also weighs 0 kg (its mass is already part of the hull's dry mass), has hyperRating 1 (the rating a
// ship with no drive outfit gets), jumpHops 1 and no hyperTraits (lock range 300 m, the "none" entry).
//
// A scanner is not generated: no hull is built with one (scanHops 0 and the base contact limit are defaults of the
// fit, not a part), so scanner stays an optional slot that may be empty.
export const coreSlots=Object.freeze(['drive','reactor','thrusters']);
export const isCoreSlot=slot=>coreSlots.includes(slot);

const words=id=>String(id).split(/[-_ ]+/).filter(Boolean);
const titleName=id=>words(id).map(word=>word[0].toUpperCase()+word.slice(1)).join(' ');
const camelName=id=>words(id).map((word,i)=>i?word[0].toUpperCase()+word.slice(1):word).join('');
const capital=text=>text[0].toUpperCase()+text.slice(1);

export const factoryPartId=(hullId,slot)=>camelName(hullId)+'Factory'+capital(slot);
export const isFactoryPart=outfit=>outfit?.factory===true;

const slotText={
  drive:{noun:'drive',blurb:'powered drive and the hyperspace coupling'},
  reactor:{noun:'reactor',blurb:'reactor'},
  thrusters:{noun:'thrusters',blurb:'manoeuvring thrusters'},
};

// Stock-part artwork comes in four design families (apps/client/public/outfit-art/factory-<slot>-<family>.webp).
// The family is the hull's vendor in the composed shipSales (alienPackages.vendor in faction-catalog.mjs); a hull
// with no vendor is a human civil or Earth Alliance design. Narn has no family image yet, so the Frazi uses the plain
// human set (a green Drazi set would mislabel it). The White Star is commission-only (no vendor): Minbari.
const vendorFamily={centauri_prime:'centauri',minbar:'minbari',zhabar:'drazi',narn:'human'};
const hullFamily={'white-star':'minbari','sun-hawk':'drazi','vorlon-fighter':'minbari','shadow-fighter':'minbari'};// Vorlon and Shadow: Minbari set until their own family images exist
export function factoryFamily(equipment,hullId){
  const vendor=equipment.shipSales?.find(sale=>sale.hullId===hullId)?.vendor;
  return equipment.hulls[hullId]?.factoryArtFamily??hullFamily[hullId]??vendorFamily[vendor]??'human';
}

function buildPart(hullId,hull,slot,family){
  const shipName=titleName(hullId),text=slotText[slot];
  const base={
    id:factoryPartId(hullId,slot),name:shipName+' factory '+text.noun,category:slot,socket:slot,size:1,
    massKg:0,volumeM3:0,price:0,tier:'Regular',rarity:'Regular',faction:'Independent',origin:'Built with the '+hull.name,
    factory:true,factoryHull:hullId,art:'outfit-art/factory-'+slot+'-'+family+'.webp',model:slot==='reactor'?'reactor':'drive',
    description:'The '+text.blurb+' the '+hull.name+' was built with. Its performance is the hull\u2019s own; replacing it sends it to your ship locker.',
  };
  if(slot==='drive')return {...base,thrustMultiplier:1,speedMultiplier:1,jumpHops:1,hyperRating:1};
  if(slot==='reactor')return {...base,reactorBonusW:0};
  return {...base,turnBonusPercent:0,rollBonusPercent:0};
}

/** Add the factory parts of every hull that has a factory loadout to `equipment` (outfits and each loadout's fit). */
export function installFactoryParts(equipment){
  const parts=new Map();
  for(const loadout of equipment.loadouts){
    const hull=equipment.hulls[loadout.hullId];
    if(!hull)continue;
    for(const slot of coreSlots){
      if(loadout.fit.some(entry=>entry.mount===slot))continue;
      const key=loadout.hullId+':'+slot;
      if(!parts.has(key)){
        const part=buildPart(loadout.hullId,hull,slot,factoryFamily(equipment,loadout.hullId));
        parts.set(key,part);
        equipment.outfits[part.id]=part;
      }
      loadout.fit.push({mount:slot,outfit:parts.get(key).id});
    }
  }
  return [...parts.values()];
}
