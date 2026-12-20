// The player Shadow fighter (owner decision 2026-12-11): the Shadows' counterpart to the Vorlon fighter, the same price (6,000 cr,
// patron-fighters.mjs), sold only to Shadow compact holders at Z'ha'dum. It reuses the NPC hull id 'shadow-fighter' (the way the
// Vorlon fighter does): the fleet fit in fleet-roster.mjs, the client model (apps/client/shadow-fighter.js), its collision boxes
// and its layout (shadow-fighter-layout.mjs) already belong to that id; player hulls live in equipment.hulls, NPC fits in
// fleetFits, so the two never share a record.
//
// Identity against the Vorlon fighter (vorlon-ships.mjs, 58 t, shield 170, recharge 32, armor 110, hull 170): the same total
// durability (460 against 450) but spent differently. The Shadow fighter is the lighter, quicker burst interceptor (same top speed, the game envelope caps both): a bigger
// hull and a thinner, slow-recharging shield, so it cannot trade for long, and one cutting beam that lands as a single hard
// stab (80 damage) on a short cycle rather than a held burn. It can break contact; it cannot win a long fight. Hold of five
// units (the minimum), one weapon port (the model's nose port), no spare hardpoints.
import {fighterMuzzle} from './shadow-fighter-layout.mjs';
import {patronFighterSale} from './patron-fighters.mjs';

export const shadowFighterId='shadow-fighter';
export const shadowFighterFitId='shadow-fighter-envoy';
export const shadowPermit='shadow';

// The forward blades' tips (shadow-fighter-layout.mjs: A forward blade, 3.5 m out, 3.7 m forward of the centre).
const bladeTip=[3.5,0,3.7];
export function addShadowFighter(equipment){
  const kestrel=equipment.hulls.kestrel;
  equipment.hulls[shadowFighterId]={
    name:'Shadow fighter',cockpitId:shadowFighterId,dryMassKg:46000,outfitMassKg:3600,outfitVolumeM3:16,
    armor:100,hull:220,cargoCrates:5,
    drive:{...kestrel.drive,reactorAvailableW:44000000,essentialW:5500000,driveRatedW:27000000,driveRatedThrustN:24500000,
      driveSupportedSpeedMps:348,weaponRatedW:15000000},
    mounts:[{id:'ray',group:'primary',socket:'gun',size:2,offset:[...fighterMuzzle],extra:false},
      {id:'blade-port',group:'secondary',socket:'gun',size:1,offset:[-bladeTip[0],bladeTip[1],bladeTip[2]],extra:false},
      {id:'blade-starboard',group:'secondary',socket:'gun',size:1,offset:[...bladeTip],extra:true},
      {id:'sheath',socket:'internal',size:2}],
  };
  // One stab on a short cycle: 80 damage every 1.9 s is 42 a second, the Vorlon beam's sustained output (42.9), delivered as
  // a burst. The beam lingers .35 s; the cooldown is the whole cycle.
  equipment.weapons.shadowFighterCut={...equipment.weapons.thread,name:'Shadow fighter cutting beam',damage:80,energyCost:40,cooldown:1.9,
    range:3600,fullRange:1500,endDamage:.35,radius:.5,flashSeconds:.25,beamSeconds:.35,color:'#dd74f4',aimClass:'medium'};
  // Two light spine emitters, one on each forward blade tip: a close-range alternative to the beam (the Vorlon petal sparks' counterpart).
  equipment.weapons.shadowSpine={...equipment.weapons.pulse,name:'Shadow blade spark',damage:7,damageType:'particle',energyCost:3,
    cooldown:.48,range:1700,fullRange:600,speed:1200,radius:1,color:'#dd74f4'};
  // Art: placeholders from the nearest existing pictures until Shadow outfit art is generated.
  Object.assign(equipment.outfits,{
    shadowCutHead:{name:'Shadow cutting beam',art:'outfit-art/rangerNeutronHead.webp',weapon:'shadowFighterCut',socket:'gun',size:2,massKg:980,volumeM3:4.5},
    shadowSpineHead:{name:'Shadow blade spark',art:'outfit-art/rangerFusionHead.webp',weapon:'shadowSpine',group:'secondary',socket:'gun',size:1,massKg:260,volumeM3:1.2},
    shadowSheath:{name:'Shadow living hull sheath',art:'outfit-art/sheathShield-signature.webp',socket:'internal',size:2,massKg:1300,volumeM3:6,shield:140,recharge:14},
  });
  equipment.loadouts.push({id:shadowFighterFitId,hullId:shadowFighterId,name:'Shadow fighter · envoy',hangarOnly:true,
    description:'A 15 m grown fighter of the Shadows. Lighter and quicker to turn than the Vorlon fighter, with one cutting beam that lands as a single hard stab and two blade sparks. Its shield is thin and slow to recover, so it wins by striking and leaving. A five-unit hold and no spare hardpoints.',
    fit:[{mount:'ray',outfit:'shadowCutHead',trigger:'primary'},
      {mount:'blade-port',outfit:'shadowSpineHead',trigger:'secondary'},{mount:'blade-starboard',outfit:'shadowSpineHead',trigger:'secondary'},
      {mount:'sheath',outfit:'shadowSheath'}]});
  equipment.shipSales.push(patronFighterSale(shadowPermit));
}
