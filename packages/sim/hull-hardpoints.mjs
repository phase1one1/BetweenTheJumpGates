// Extra mounts are optional hardpoints measured in the same local coordinates
// as the factory muzzles. Their firing group and socket are independent.
const primary=(id,size,offset)=>({id,group:'primary',socket:'gun',size,offset});
const gun=(id,size,offset)=>({id,group:'secondary',socket:'gun',size,offset});
const rack=(id,size,offset)=>({id,group:'secondary',socket:'rack',size,offset});
// Owner decision 2026-11-27: every weapon mount takes every weapon. Mount size, socket and group no longer
// limit what fits; the weapon's own kind picks its trigger. Mounts are listed per hull (larger hulls carry
// more); the table is pinned in hull-hardpoints.test.mjs. Only mounts from each hull's original design are listed
// here (owner 2026-11-28): extra weapon mounts come from the paid retrofit positions in flight-content.mjs.
const layouts={
  'white-star':['Ranger escort'],
  caravan:['Bulk freighter'],
  'vorlon-fighter':['Vorlon fighter'],
  'shadow-fighter':['Shadow fighter'],
  technomage:['Techno-mage transport'],
  'sun-hawk':['Medium warship'],
  meridian:['Courier shuttle'],
  swift:['Light courier'],
  flyer:['Diplomatic flyer'],
  kestrel:['Interceptor',650,3.5,primary('wing-gun',1,[-3.3,-.38,3])],
  sentri:['Medium fighter',600,3.2,primary('wing-gun',1,[3.6,-.13,1.52])],
  frazi:['Heavy fighter',900,4.8,primary('wing-gun',2,[0,-.52,4])],
  aurora:['Space superiority fighter',640,3.5,primary('wing-gun',1,[1.3,.75,2.8])],
  sky_serpent:['Strike fighter',1150,6.2,primary('wing-gun',1,[0,.8,1.7]),gun('ventral-gun',1,[0,-.7,1.7])],
  nial:['Heavy fighter',1450,7.6,primary('wing-gun',2,[-1.949,-1.125,2.24]),gun('ventral-gun',1,[0,2.25,2.24])],
  lantern:['Passenger liner',560,3,gun('aft-gun',1,[-2,-.5,-4])],
  frontier:['Freighter',900,4.8,rack('port-rack',2,[-5.9,-2.72,6.5])],
  gantry:['Industrial hauler',1300,6.8,primary('dorsal-gun',1,[0,1.8,5]),gun('port-gun',1,[-5,.5,-5])],
};
// The surveyed Flyer rack retrofit plus one size-1 light launcher at its full
// 10-round magazine requires 2,656 kg. The existing Meridian rack requires
// 2,046 kg at full load. Raise each hull's baseline allowance enough to permit
// that normal fit; the retrofit frame itself grants no capacity.
// Swift has only 1,950 kg baseline capacity; its 70 kg frame + the stocked
// Narn railgun and full magazine totals 1,977 kg, so add the minimum rounded
// 30 kg to keep that regular-stock option usable.
const fittingCapacityAdjustments={meridian:100,flyer:550,swift:30,aurora:100};// aurora +100 kg: owner 2026-12-05

export function configureHardpoints(equipment){
  for(const [hullId,hull] of Object.entries(equipment.hulls)){
    const [shipClass,mass=0,volume=0,...extra]=layouts[hullId]??[hull.shipClass];
    hull.shipClass=shipClass;
    hull.outfitMassKg+=mass;
    hull.outfitMassKg+=fittingCapacityAdjustments[hullId]??0;
    hull.outfitVolumeM3+=volume;
    const factory=equipment.loadouts.find(f=>f.hullId===hullId);
    for(const item of factory.fit.filter(i=>i.trigger)){
      hull.mounts.find(m=>m.id===item.mount).group=item.trigger;
    }
    hull.mounts.push(...extra.map(m=>({...m,extra:true})));
    // The first primary and first secondary mount are the hull's two head mounts (the short fit ID names them);
    // every other weapon mount is listed individually in the fit ID.
    const heads=new Set();
    for(const group of ['primary','secondary']){
      const head=hull.mounts.find(m=>!m.extra&&m.group===group&&Array.isArray(m.offset));
      if(head)heads.add(head.id);
    }
    for(const m of hull.mounts)if(Array.isArray(m.offset)&&!heads.has(m.id))m.extra=true;
  }
}
