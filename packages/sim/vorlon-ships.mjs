// Vorlon ships (owner decision 2026-11-27): shared constants for the client models (apps/client/vorlon-ships.js) and the sim.
//  - vorlon-fighter: the canon Vorlon fighter, player-purchasable. Sold only at the Vorlon Homeworld, only to a pilot who
//    holds the Vorlon compact (account.patrons.compact==='vorlon'); the homeworld itself is reachable only with that compact.
//    Also an NPC hull (fleetFits) for story escorts.
//  - vorlon-transport: the canon Vorlon transport (Kosh's ship class, 131 m). NPC only, for story set-pieces.
//  - vorlon-planet-killer: the canon planet-killer. NPC only, about 4 km long in the chapter 4 set-pieces.
// Story set-piece copies are spawned with the mission `invulnerable` flag (mission-scenarios.mjs).
import {patronFighterPrice,patronFighterSale} from './patron-fighters.mjs';
export const vorlonFighterId='vorlon-fighter';
export const vorlonFighterFitId='vorlon-fighter-envoy';
export const vorlonTransportId='vorlon-transport';
export const vorlonPlanetKillerId='vorlon-planet-killer';
export const vorlonYard='vorlon_homeworld-port';
export const vorlonPermit='vorlon';
export const vorlonFighterPrice=patronFighterPrice;// owner 2026-12-11: both patron fighters cost 6,000 cr (patron-fighters.mjs), above the Sun-Hawk

// Hull-local metres, +Z forward. The fighter is 22 m (canon 21.92 m) and flies tentacles first (owner 2026-11-28, like the
// transport): tentacle tips at z 13.95 (the front), the bud's nose at z -8.6 (the stern).
export const vorlonFighterMuzzles=Object.freeze({
  lance:[0,0,13.95],
  // Secondary spark emitters on the port and starboard sides of the converging tentacles.
  port:[-.6,0,12.8],starboard:[.6,0,12.8],
});
// A round disc with forward tentacles, stretched to an oval and scaled to about 4 km long and 2.3 km across.
export const planetKillerScale=2.15;
export const planetKillerStretch=Object.freeze({x:.8,y:1,z:1.3});
export const planetKillerPoint=([x,y,z])=>[x*planetKillerStretch.x*planetKillerScale,y*planetKillerStretch.y*planetKillerScale,z*planetKillerStretch.z*planetKillerScale];
// Focal point where the four forward tentacles converge (design units, then game metres). The weapon is scripted.
export const planetKillerDesignFocus=Object.freeze([0,0,860]);
export const planetKillerFocus=Object.freeze(planetKillerPoint(planetKillerDesignFocus));

const b=(x,y,z,w,h,d)=>({x,y,z,hx:w/2,hy:h/2,hz:d/2});
// Collision proxies, matched to the client models.
export function vorlonFighterBoxes(){
  // Tentacles first (owner 2026-11-28): body and bud (z -8.6 to 1.3), the four petals (up to 2.3 m off the axis, z -8.6 to
  // -1.8), and the four tentacle arches that meet at the focal point (z 13.95).
  return [b(0,0,-3.65,3.2,3.2,9.9),b(0,1.75,-5.2,2.4,1.1,6.8),b(0,-1.75,-5.2,2.4,1.1,6.8),b(-1.75,0,-5.2,1.1,2.4,6.8),b(1.75,0,-5.2,1.1,2.4,6.8),
    ...[[-1,-1],[-1,1],[1,-1],[1,1]].map(([sx,sy])=>b(sx*1.55,sy*1.55,6.3,1.9,1.9,15.3))];
}
export function vorlonTransportBoxes(){
  // Owner corrections 2026-11-27: the transport flies tentacles first. Tentacles and whips forward (z 8 to 72), lobed body,
  // the bulb astern (z -22 to -61), and the four sail petals hinged at the bulb's aft tip, leaning gently forward (out to
  // about 64 m from the axis, z -36 to -61).
  return [b(0,0,-42,30,28,40),b(0,0,-8,25,23,40),b(0,0,40,26,26,64),
    ...[[-1,-1],[-1,1],[1,-1],[1,1]].map(([sx,sy])=>b(sx*25,sy*25,-48.5,50,50,25))];
}
export function vorlonPlanetKillerBoxes(){
  // Design units (the round model), mapped through the stretch and scale: disc, petal wings, tentacles, stern drive pods.
  const s=planetKillerStretch,k=planetKillerScale;
  return [b(0,0,0,1080,220,720),b(0,0,0,720,220,920),b(0,0,0,920,220,880),
    b(-560,0,-80,170,260,640),b(560,0,-80,170,260,640),b(0,0,620,560,300,500),b(0,0,-470,700,150,140)]
    .map(box=>({x:box.x*s.x*k,y:box.y*s.y*k,z:box.z*s.z*k,hx:box.hx*s.x*k,hy:box.hy*s.y*k,hz:box.hz*s.z*k}));
}

export function addVorlonFighter(equipment){
  const kestrel=equipment.hulls.kestrel;
  const gun=(id,group,offset,size,extra=false)=>({id,group,socket:'gun',size,offset:[...offset],extra});
  // Identity against the White Star (white-star.mjs): about the same top speed (the game's speed envelope caps both; the
  // fighter's flight limit is 429 m/s against 423), much quicker to accelerate and turn (a third of the mass), and a
  // shield that refills faster. It pays with under half the hull and armour, a six-unit hold, one
  // sharp forward beam with lower sustained damage than the neutron beam, two light sparks instead of four fusion guns and two
  // turrets, and no mage or extra hardpoints.
  equipment.hulls[vorlonFighterId]={
    name:'Vorlon fighter',cockpitId:vorlonFighterId,dryMassKg:58000,outfitMassKg:4600,outfitVolumeM3:20,
    armor:110,hull:170,cargoCrates:6,
    drive:{...kestrel.drive,reactorAvailableW:46000000,essentialW:6000000,driveRatedW:27000000,driveRatedThrustN:23000000,
      driveSupportedSpeedMps:348,weaponRatedW:17000000},
    mounts:[gun('lance','primary',vorlonFighterMuzzles.lance,2),
      gun('petal-port','secondary',vorlonFighterMuzzles.port,1),gun('petal-starboard','secondary',vorlonFighterMuzzles.starboard,1,true),
      {id:'sheath',socket:'internal',size:2}],
  };
  // Held beam (owner decision 2026-11-28, same rule as the White Star neutron beam): burns while the primary trigger is down,
  // drawing 30 capacitor a second (the old 55 per 2.8 s was 19.6 a second, but capacitor regenerates 5 + 15 x weapon power a
  // second, so 20 a second never ran dry), at the old 120 / 2.8 s = 42.9 damage a second; the neutron beam does 77 for 40.
  equipment.weapons.vorlonLance={...equipment.weapons.thread,name:'Vorlon fighter energy beam',damage:120,energyCost:55,cooldown:3.6,
    range:4200,fullRange:1600,endDamage:.35,radius:.5,flashSeconds:.3,color:'#f4f09a',beamSeconds:2.8,aimClass:'medium',
    heldBeam:true,heldEnergyPerSecond:30,heldMinSeconds:.3,heldRecoverySeconds:.8};
  equipment.weapons.vorlonSpark={...equipment.weapons.pulse,name:'Vorlon petal spark',damage:7,damageType:'particle',energyCost:3,
    cooldown:.42,range:1700,fullRange:600,speed:1200,radius:1,color:'#dff4ff'};
  // Art: placeholders from the nearest existing pictures until Vorlon outfit art is generated (brief in docs/reviews/evidence/vorlon-ships).
  Object.assign(equipment.outfits,{
    vorlonLanceHead:{name:'Vorlon beam focus',art:'outfit-art/rangerNeutronHead.webp',weapon:'vorlonLance',socket:'gun',size:2,massKg:1100,volumeM3:5},
    vorlonSparkHead:{name:'Vorlon petal spark',art:'outfit-art/rangerFusionHead.webp',weapon:'vorlonSpark',group:'secondary',socket:'gun',size:1,massKg:280,volumeM3:1.3},
    vorlonSheath:{name:'Vorlon living hull sheath',art:'outfit-art/sheathShield-signature.webp',socket:'internal',size:2,massKg:1500,volumeM3:7,shield:170,recharge:32},
  });
  equipment.loadouts.push({id:vorlonFighterFitId,hullId:vorlonFighterId,name:'Vorlon fighter · envoy',hangarOnly:true,
    description:'A 22 m living fighter grown by the Vorlons. Very fast and agile, with a self-renewing sheath, one forward energy beam and two petal sparks. Light hull, a six-unit hold and no spare hardpoints.',
    fit:[{mount:'lance',outfit:'vorlonLanceHead',trigger:'primary'},
      {mount:'petal-port',outfit:'vorlonSparkHead',trigger:'secondary'},{mount:'petal-starboard',outfit:'vorlonSparkHead',trigger:'secondary'},
      {mount:'sheath',outfit:'vorlonSheath'}]});
  equipment.shipSales.push(patronFighterSale(vorlonPermit));
}
