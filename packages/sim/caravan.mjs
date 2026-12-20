// Caravan spine freighter: shared constants for the client model and the sim hull.
// Owner request 2026-11-27: a purchasable cargo hauler with a big hold, a low-tier defensive turret by default
// and six empty side hardpoints. Their guns fire forward on the primary trigger (owner 2026-12-18).
export const caravanId='caravan';
export const caravanFitId='caravan-hauler';
// Design units to game metres: the model is authored about 122 units long and flies at about 100 m
// (coordinator decision 2026-11-27: a big hauler, about the bulk freighter's length).
export const caravanScale=.82;
// The NPC cargo freighter uses the same model at about 61 m, inside the old 64 m 'cargo' traffic envelope
// (medium blast class, as before).
export const cargoFreighterScale=.5;
// The design runs from the drive throats (z -49) to the hook tip (z 73.6). The hull origin sits at the middle of
// that length, so traffic avoidance and blast spheres centred on the ship cover it evenly.
export const caravanCentre=12.3;
// Sold only at human yards: Babylon 5 (station), New Harbor (harbor), Io (sol-port) and Orion (carthage_reach-port).
export const caravanYards=Object.freeze(['station','harbor','sol-port','carthage_reach-port']);
export const caravanPrice=2400;

const S=caravanScale,m=v=>Math.round(v*S*1000)/1000,mz=z=>m(z-caravanCentre);
// Side hardpoints sit on the outboard deck of the three forward cargo boxes (design x 23, y -9.3 just above the
// sloped deck, z 30/10/-10). The broadside ids are stored in saved fits, so they stay.
export const broadsideMounts=Object.freeze(['port','starboard'].flatMap(side=>[30,10,-10].map((z,i)=>Object.freeze({
  id:'broadside-'+side+'-'+(i+1),offset:[m(side==='port'?-23:23),m(-9.3),mz(z)],
}))));

// Collision proxies in the model's design units (apps/client/caravan-freighter.js), scaled to metres:
// spine, two ball joints, tail, eight cargo boxes, four strut pairs, command pylon, tilted disc and hook.
export function caravanBoxes(scale){
  const b=(x,y,z,w,h,d)=>({x:x*scale,y:y*scale,z:(z-caravanCentre)*scale,hx:w*scale/2,hy:h*scale/2,hz:d*scale/2});
  return [b(0,0,-.25,7,7,75.5),b(0,0,0,9,9,9),b(0,0,42,9,9,9),b(0,0,-43.5,6,6,11),
    ...[-1,1].flatMap(s=>[30,10,-10,-30].flatMap(z=>[b(s*16,-10.5,z,20,7,16),b(s*5.4,-3.6,z,4.2,5.4,2.2)])),
    // Owner review round 8: upright triangular pylon (y -5..5.5, z 41..55) and the disc level with the spine.
    b(0,.25,48,7.2,10.5,14),b(0,0,60.5,22,8,21),b(0,-5.2,70.8,2,4.5,5.5)];
}

export function addCaravan(equipment){
  const frontier=equipment.hulls.frontier;
  equipment.hulls[caravanId]={
    name:'Caravan freighter',cockpitId:'frontier',
    // Heavy and slow: about 5.4x the Frontier lighter's dry mass on 3.9x its thrust (about 72 % of its
    // acceleration, 79 % of its top speed; the drive test floor is a 208 m/s balanced cruise) and handling
    // at the hullHandlingScale floor, under half the Frontier's turn rate. Armour-heavy, big hold, 100 m target.
    dryMassKg:820000,outfitMassKg:9200,outfitVolumeM3:52,armor:300,hull:460,cargoCrates:160,
    drive:{...frontier.drive,reactorAvailableW:56000000,essentialW:9000000,driveRatedW:30000000,
      driveRatedThrustN:70000000,driveSupportedSpeedMps:166,weaponRatedW:30000000},
    mounts:[
      // Forward cutting laser on the docking-hook bracket, the foremost point of the hull.
      {id:'bow-gun',socket:'gun',size:1,offset:[0,m(-5.4),mz(73.8)]},
      {id:'dorsal-turret',socket:'gun',size:1,offset:[0,m(4.1),mz(36)]},
      // Empty at purchase.
      ...broadsideMounts.map(({id,offset})=>({id,group:'primary',socket:'gun',size:2,offset:[...offset],extra:true})),
      {id:'screen',socket:'internal',size:2},{id:'mage-utility',socket:'internal',size:1},
    ],
  };
  equipment.loadouts.push({id:caravanFitId,hullId:caravanId,name:'Caravan · hauler',hangarOnly:true,
    description:'A 100 m spine freighter with a 160-unit hold, a forward laser and a Guardian point-defense turret. Six empty side hardpoints take guns that fire forward.',
    fit:[{mount:'bow-gun',outfit:'laserHead',trigger:'primary'},{mount:'dorsal-turret',outfit:'defenseLaser',trigger:'secondary'},
      {mount:'screen',outfit:'courierScreen'}]});
  equipment.shipSales.push({hullId:caravanId,loadoutId:caravanFitId,price:caravanPrice,ports:caravanYards});
}
